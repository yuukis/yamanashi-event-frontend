import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Box, Flex, Heading, Image, LightMode, LinkBox, LinkOverlay, Text } from '@chakra-ui/react';
import { FiArrowRight } from 'react-icons/fi';
import type { ApiEvent } from '../types/events';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { IntroCardAvatar } from './IntroCardAvatar';
import { loadIntroCard } from '../utils/introCardStore';
import { subscribeIntroCardsChanged } from '../utils/introCardEvents';
import { loadReceivedCards, RECEIVED_CARDS_PATH, receivedCardKey, type ReceivedCard } from '../utils/introCardReceived';
import { getReceivedAvatars } from '../utils/receivedAvatarStore';
import { buildIntroCardPlacePath, INTRO_CARD_PATH, isIntroCardShareAvailable } from '../utils/introCardShare';
import { getAvatarBgToken } from '../utils/introCardAvatar';
import {
  BANNER_FACES,
  formatLatestReceived,
  getBannerCardOwner,
  getBannerCardState,
  type BannerCardState,
  type BannerMiniEvent,
} from '../utils/introCardBanner';

// トップページのイベント名刺の入口(Issue #224)。スマホは一覧の上の細い帯(strip)、
// パソコンは右の列の開催レポートの下の枠(panel)。
// 上の夜空の札は自分の名刺(/card)へ、下はもらった名刺(/cards)へ。もらった名刺が無ければ出さない。
// 札はイベント名刺のページと同じ夜空の色にし、ライト・ダークに関係なく同じ見た目にする

const NIGHT_BG = 'radial-gradient(120% 160% at 0% 0%, #3a2878 0%, #1a1440 60%, #0e1230 100%)';
const NIGHT_EDGE = '#1a1440';
// ★の会が開催中で、いま見せどきのときだけ、札を光らせる(ふだんは目立たせない)
const NIGHT_LIVE_SHADOW = '0 0 0 2px rgba(255, 154, 139, 0.85), 0 6px 22px rgba(255, 126, 179, 0.5)';
const BAND_BG = 'linear-gradient(120deg, #ff9a8b 0%, #ff7eb3 48%, #9b7bff 100%)';
// 折り返すときは読点の後で折れるよう、塊ごとに分けておく
const NEW_TITLE_PARTS = ['行ったイベントが、', 'あなたの名刺に'];

type IntroCardBannerProps = {
  variant: 'strip' | 'panel';
  markedUids: ReadonlySet<string>;
  events: ApiEvent[];
};

export function IntroCardBanner({ variant, markedUids, events }: IntroCardBannerProps) {
  const [now] = useState(() => new Date());
  const [card, setCard] = useState(() => loadIntroCard());
  const [received, setReceived] = useState(() => loadReceivedCards());
  // 画像を読み直すきっかけ(引き継ぎで取り込んだ画像は、名刺より少し遅れて置かれる)
  const [imagesVersion, setImagesVersion] = useState(0);
  const faceCodes = useMemo(() => received.slice(0, BANNER_FACES).map(receivedCardKey), [received]);
  const [faceImages, setFaceImages] = useState<Map<string, string>>(() => new Map());

  // QR から開いたトップページで引き継ぎを取り込むと、名刺が変わる。読み直さないと前の名刺が出たままになる
  useEffect(() => subscribeIntroCardsChanged(() => {
    setCard(loadIntroCard());
    setReceived(loadReceivedCards());
    setImagesVersion((version) => version + 1);
  }), []);

  useEffect(() => {
    if (faceCodes.length === 0) {
      return;
    }
    let cancelled = false;
    getReceivedAvatars(faceCodes)
      .then((images) => {
        if (!cancelled) {
          setFaceImages(images);
        }
      })
      .catch(() => {
        // 画像が読めなくても、頭文字の顔で出す
      });
    return () => {
      cancelled = true;
    };
  }, [faceCodes, imagesVersion]);

  const state = useMemo(() => getBannerCardState(card, markedUids, events, now), [card, markedUids, events, now]);

  // 名刺を見せられない設定(sync-backend が無いサイト)では、入口ごと出さない
  if (!isIntroCardShareAvailable()) {
    return null;
  }

  const faces = received.slice(0, BANNER_FACES).map((item) => ({ item, image: faceImages.get(receivedCardKey(item)) ?? null }));
  return variant === 'strip'
    ? <BannerStrip state={state} received={received} faces={faces} />
    : <BannerPanel state={state} received={received} faces={faces} />;
}

type Face = { item: ReceivedCard; image: string | null };

// ふだんは押せるもの共通の白地＋枠線にし、色は名刺の絵だけに任せる(一覧より先に目が行かないように)。
// ★の会が開催中で、いま見せどきのときだけ夜空にする。ふだんとの差で「今が使いどき」と伝える
function bannerTone(isLive: boolean) {
  return isLive
    ? {
      surface: { bgImage: NIGHT_BG, color: 'white', boxShadow: NIGHT_LIVE_SHADOW },
      hoverBg: 'whiteAlpha.100',
      note: 'whiteAlpha.800',
      arrow: 'white',
      divider: 'whiteAlpha.300',
      edge: NIGHT_EDGE,
    }
    : {
      surface: { bg: 'bg.surface', color: 'fg.default', border: '1px solid', borderColor: 'border.default' },
      hoverBg: 'bg.surfaceHover',
      note: 'fg.secondary',
      arrow: 'fg.secondary',
      divider: 'border.default',
      edge: 'var(--chakra-colors-bg-surface)',
    };
}
type PartsProps = { state: BannerCardState; received: ReceivedCard[]; faces: Face[] };

// title は塊に分けて組むので、読み上げでは label を一続きの名前として使う
// 開催中の★の会があれば、その会を選んだ状態で「いま参加しているイベントは？」を開く(ほかの会にも選び直せる)
function cardTexts(state: BannerCardState): { title: ReactNode; label: string; note: string; href: string; isLive: boolean } {
  if (state.kind === 'new') {
    return { title: <NewTitle />, label: NEW_TITLE_PARTS.join(''), note: '会場で見せて、話のきっかけに', href: INTRO_CARD_PATH, isLive: false };
  }
  if (state.livePlace) {
    // 開催中は「いま見せる」ことだけを言う。名前を添えると、狭い幅では名前がほとんど切れてしまう
    return { title: '名刺を見せる', label: '名刺を見せる', note: `${state.livePlace.title} で`, href: buildIntroCardPlacePath(state.livePlace.uid), isLive: true };
  }
  const owner = getBannerCardOwner(state.name);
  return { title: <OwnerName name={owner} suffix={'の名刺'} />, label: `${owner}の名刺`, note: '会場で見せる', href: INTRO_CARD_PATH, isLive: false };
}

function NewTitle() {
  return (
    <>
      {NEW_TITLE_PARTS.map((part) => <Box as={'span'} key={part} display={'inline-block'}>{part}</Box>)}
    </>
  );
}

// 長い名前は名前の側だけを「…」で切り、「の名刺」は必ず残す
function OwnerName({ name, suffix }: { name: string; suffix: string }) {
  return (
    <Flex as={'span'} minW={0}>
      <Box as={'span'} overflow={'hidden'} textOverflow={'ellipsis'} whiteSpace={'nowrap'}>{name}</Box>
      <Box as={'span'} flexShrink={0} whiteSpace={'nowrap'}>{suffix}</Box>
    </Flex>
  );
}

function BannerStrip({ state, received, faces }: PartsProps) {
  const { title, label, note, href, isLive } = cardTexts(state);
  const tone = bannerTone(isLive);
  return (
    // 下の「今後の開催予定」の見出しが帯とつながって見えないよう、見出しの下より広く空ける
    // (帯も一覧のカードも白地＋枠線なので、近いと見出しが帯の側に属して見える)
    <Flex as={'aside'} aria-label={'イベント名刺'} {...tone.surface} borderRadius={'xl'} overflow={'hidden'} align={'stretch'} mb={'4'}>
      <LinkBox flex={'1'} minW={0} display={'flex'} alignItems={'center'} gap={'3'} px={'3.5'} py={'3'} _hover={{ bg: tone.hoverBg }}>
        <MiniCard state={state} size={'sm'} />
        <Box flex={'1'} minW={0}>
          <LinkOverlay href={href} aria-label={label} display={'block'} fontSize={'md'} fontWeight={'bold'} {...VOICE_HEADING_PROPS} lineHeight={'short'} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
            {title}
          </LinkOverlay>
          <Text fontSize={'xs'} color={tone.note} noOfLines={1}>{note}</Text>
        </Box>
        {received.length === 0 && <Box color={tone.arrow}><FiArrowRight aria-hidden /></Box>}
      </LinkBox>
      {received.length > 0 && (
        <LinkBox display={'flex'} alignItems={'center'} gap={'1.5'} px={'3.5'} borderLeft={'1px solid'} borderColor={tone.divider} _hover={{ bg: tone.hoverBg }}>
          <Faces faces={faces} edge={tone.edge} />
          <LinkOverlay href={RECEIVED_CARDS_PATH} aria-label={`もらった名刺 ${received.length}枚`} fontSize={'sm'} fontWeight={'bold'} whiteSpace={'nowrap'} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
            {received.length}枚
          </LinkOverlay>
        </LinkBox>
      )}
    </Flex>
  );
}

function BannerPanel({ state, received, faces }: PartsProps) {
  const { title, label, note, href, isLive } = cardTexts(state);
  const tone = bannerTone(isLive);
  return (
    <Box as={'section'} aria-labelledby={'intro-card-banner-title'} bg={'bg.tint'} borderRadius={'xl'} p={'4'} display={'flex'} flexDirection={'column'} gap={'2.5'}>
      <Heading as={'h2'} id={'intro-card-banner-title'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'}>イベント名刺</Heading>
      <LinkBox {...tone.surface} borderRadius={'xl'} p={'4'} transition={'background 120ms ease-out'} _hover={isLive ? undefined : { bg: tone.hoverBg }}>
        {state.kind === 'new' ? (
          <Flex direction={'column'} gap={'3.5'}>
            {/* 見出しは1行で読めるよう、絵の横でなく上に置く */}
            <LinkOverlay href={href} aria-label={label} fontSize={'md'} fontWeight={'bold'} {...VOICE_HEADING_PROPS} lineHeight={'short'} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
              {title}
            </LinkOverlay>
            <Flex align={'flex-end'} justify={'space-between'} gap={'3'}>
              <MiniCard state={state} size={'lg'} />
              {/* 押せるのは札全体。ボタンの形は、押すと作る画面へ進むことを見せる印 */}
              {/* ほかのページへ進む印なので、誘導ボタン(guide)と同じ見た目 */}
              <Flex as={'span'} flexShrink={0} align={'center'} gap={'1.5'} h={'9'} px={'4'} borderRadius={'full'} border={'1px solid'} borderColor={'fg.primary'} bg={'bg.surface'} color={'fg.primary'} fontSize={'sm'} fontWeight={'bold'} aria-hidden>
                名刺を作る <FiArrowRight />
              </Flex>
            </Flex>
          </Flex>
        ) : (
          <Flex align={'center'} gap={'3.5'}>
            {/* 名前を切らずに読めるよう、作った人の絵は小さい方にする */}
            <MiniCard state={state} size={'sm'} />
            <Box flex={'1'} minW={0}>
              <LinkOverlay href={href} aria-label={label} display={'block'} fontSize={'md'} fontWeight={'bold'} {...VOICE_HEADING_PROPS} lineHeight={'short'} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
                {title}
              </LinkOverlay>
              <Text fontSize={'xs'} color={tone.note} noOfLines={1}>{note}</Text>
            </Box>
            <Box color={tone.arrow}><FiArrowRight aria-hidden /></Box>
          </Flex>
        )}
      </LinkBox>
      {received.length > 0 && (
        <LinkBox display={'flex'} alignItems={'center'} gap={'3'} px={'3.5'} py={'3'} borderRadius={'lg'} border={'1px solid'} borderColor={'border.default'} bg={'bg.surface'} _hover={{ bg: 'bg.surfaceHover' }}>
          <Faces faces={faces} edge={'var(--chakra-colors-bg-surface)'} />
          <Box flex={'1'} minW={0}>
            <LinkOverlay href={RECEIVED_CARDS_PATH} display={'block'} fontSize={'sm'} fontWeight={'bold'} color={'fg.default'} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
              もらった名刺 {received.length}枚
            </LinkOverlay>
            <Text fontSize={'xs'} color={'fg.secondary'} noOfLines={1}>{formatLatestReceived(received[0])}</Text>
          </Box>
          <Box color={'fg.secondary'}><FiArrowRight aria-hidden /></Box>
        </LinkBox>
      )}
    </Box>
  );
}

// もらった名刺の顔を重ねる。縁取りは置いた地の色にして、重なりの境目を見せる。
// 顔の色は名刺の中と同じく、ライト・ダークに関係なく明るい見た目にする
function Faces({ faces, edge }: { faces: Face[]; edge: string }) {
  return (
    <Flex aria-hidden flexShrink={0}>
      {/* 縁取りは置いた地の色(ダークなら暗い色)のまま。明るくするのは顔だけ */}
      {faces.map(({ item, image }, index) => (
        <Box key={receivedCardKey(item)} ml={index === 0 ? '0' : '-2.5'} borderRadius={'full'} border={'2px solid'} style={{ borderColor: edge }}>
          <LightMode>
            <Box data-theme={'light'} borderRadius={'full'}>
              <IntroCardAvatar name={item.name ?? ''} imageSrc={image} size={7} />
            </Box>
          </LightMode>
        </Box>
      ))}
    </Flex>
  );
}

// 札の中の小さな名刺の絵。大きい絵(パソコン)には会の名前を並べる。会が無いときは線だけ
function MiniCard({ state, size }: { state: BannerCardState; size: 'sm' | 'lg' }) {
  const isLarge = size === 'lg';
  const faceBg = state.kind === 'made' && state.name.trim() ? getAvatarBgToken(state.name) : 'gray.200';
  return (
    <Flex aria-hidden direction={'column'} flexShrink={0} w={isLarge ? '6.75rem' : '2.75rem'} h={isLarge ? '4.75rem' : '8'} borderRadius={isLarge ? 'lg' : 'md'} bg={'white'} overflow={'hidden'} boxShadow={'0 3px 10px rgba(0, 0, 0, 0.35)'} transform={'rotate(-4deg)'}>
      <Box h={isLarge ? '3.5' : '2'} flexShrink={0} bgImage={BAND_BG} />
      <Box boxSize={isLarge ? '5' : '3'} mt={isLarge ? '-1.5' : '-1'} ml={isLarge ? '2' : '1'} flexShrink={0} borderRadius={'full'} border={'2px solid white'} bg={faceBg} overflow={'hidden'}>
        {state.kind === 'made' && state.avatar && <Image src={state.avatar} alt={''} boxSize={'full'} objectFit={'cover'} />}
      </Box>
      {isLarge && state.events.length > 0
        ? <MiniEvents events={state.events} />
        : <MiniLines isLarge={isLarge} />}
    </Flex>
  );
}

function MiniEvents({ events }: { events: BannerMiniEvent[] }) {
  return (
    <Flex direction={'column'} gap={'0.5'} px={'2'} pt={'1'} color={'gray.800'} fontSize={'0.5625rem'} lineHeight={'1.3'}>
      {events.map((event) => (
        <Flex key={event.uid} gap={'1'} minW={0} whiteSpace={'nowrap'}>
          <Box as={'span'} fontWeight={'extrabold'} flexShrink={0}>{event.date}</Box>
          <Box as={'span'} overflow={'hidden'} textOverflow={'ellipsis'}>{event.title}</Box>
        </Flex>
      ))}
    </Flex>
  );
}

function MiniLines({ isLarge }: { isLarge: boolean }) {
  return (
    <Flex direction={'column'} gap={isLarge ? '1' : '0.5'} px={isLarge ? '2' : '1'} pt={isLarge ? '1.5' : '1'}>
      <Box h={'0.5'} w={isLarge ? '70%' : '60%'} bg={'gray.300'} borderRadius={'full'} />
      {isLarge && <Box h={'0.5'} w={'55%'} bg={'gray.200'} borderRadius={'full'} />}
      {isLarge && <Box h={'0.5'} w={'62%'} bg={'gray.200'} borderRadius={'full'} />}
    </Flex>
  );
}
