import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Box,
  Button,
  Flex,
  HStack,
  Heading,
  Link,
  LinkBox,
  LinkOverlay,
  Skeleton,
  Stack,
  Tag,
  Text,
  Wrap,
  WrapItem,
  type BoxProps,
} from '@chakra-ui/react';
import { FiArrowRight, FiExternalLink } from 'react-icons/fi';
import { FaXTwitter } from 'react-icons/fa6';
import { SiFacebook, SiGithub } from 'react-icons/si';
import { PiCardsThreeLight } from 'react-icons/pi';
import { CommunityLogo } from '../components/CommunityLogo';
import { CalendarAddMenu } from '../components/EventDetailParts';
import { IntroCardAvatar } from '../components/IntroCardAvatar';
import { MarkButton } from '../components/MarkButton';
import { CardBurst, IntroCardEventDate, IntroCardStage, PaperCard, PaperSectionLabel, StageHeading, StageNote } from '../components/IntroCardStage';
import '../style.css';
import { VOICE_HEADING_PROPS, VOICE_TEXT_PROPS } from '../voiceText';
import { fetchEvent, fetchGroups, fetchUpcomingEvents, GROUPS_SUMMARY_FIELDS } from '../utils/api';
import { buildEventPagePath } from '../utils/eventPage';
import { buildGroupPagePath } from '../utils/groupPage';
import { sortCardEvents } from '../utils/introCard';
import { INTRO_CARD_PATH, isInPlaceWindow } from '../utils/introCardShare';
import {
  RECEIVED_CARDS_PATH,
  addReceivedCard,
  fetchIntroCardWithRetry,
  findReceivedCard,
  formatProfileLabel,
  formatReceivedAt,
  normalizeCardCode,
  normalizeCardDay,
  receivedCardKey,
  buildReceivedCardPath,
  pickNextGroupEvents,
  removeReceivedCard,
  setReceivedCardPlaceTitle,
  type ReceivedCard,
} from '../utils/introCardReceived';
import { markEvent, unmarkEvent } from '../utils/markedEvents';
import { getMarkedEventsSnapshot, subscribeMarkedEvents, updateMarkedEventsData } from '../utils/markedEventsStore';
import { useNoIndex } from '../utils/useNoIndex';
import { getProfileService, type ProfileService } from '../utils/profileService';
import { getReceivedAvatars } from '../utils/receivedAvatarStore';
import { REGION_NAME, SITE_NAME } from '../utils/site';
import type { ApiEvent, ApiGroup } from '../types/events';

type ReadState =
  | { kind: 'loading' }
  // avatar: いま受け取った画像。前にもらったカードでは undefined(端末の IndexedDB から読む)
  | { kind: 'ready'; card: ReceivedCard; avatar?: string | null }
  | { kind: 'not-found' }
  | { kind: 'retryable'; isRateLimited: boolean };

type Details = {
  isLoading: boolean;
  events: ApiEvent[];
  place: ApiEvent | null;
  groups: ApiGroup[];
  nextEvents: ApiEvent[];
};

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

// 1件だけ引けなかった(中止で消えたなど)ときは、その会を出さずに続ける
async function fetchEventOrNull(uid: string): Promise<ApiEvent | null> {
  try {
    return (await fetchEvent(uid))?.event ?? null;
  } catch {
    return null;
  }
}

function useCardDetails(card: ReceivedCard | null, now: Date): Details {
  const [details, setDetails] = useState<Details>({ isLoading: true, events: [], place: null, groups: [], nextEvents: [] });
  useEffect(() => {
    if (!card) {
      return;
    }
    let cancelled = false;
    Promise.all([
      Promise.all(card.events.map(fetchEventOrNull)),
      card.place ? fetchEventOrNull(card.place) : Promise.resolve(null),
      fetchGroups(GROUPS_SUMMARY_FIELDS).catch(() => [] as ApiGroup[]),
      card.groups.length > 0 ? fetchUpcomingEvents().then((res) => res.events).catch(() => [] as ApiEvent[]) : Promise.resolve([] as ApiEvent[]),
    ]).then(([events, place, groups, upcoming]) => {
      if (cancelled) {
        return;
      }
      const shownPlace = place && isInPlaceWindow(place, now) ? place : null;
      setDetails({
        isLoading: false,
        // 送られてきた順(選んだ順)ではなく、作る画面と同じ新しい順に並べる
        events: sortCardEvents(card.events, events.filter((event): event is ApiEvent => event !== null)),
        place,
        groups: card.groups.map((key) => groups.find((group) => group.key === key)).filter((group): group is ApiGroup => group !== undefined),
        nextEvents: pickNextGroupEvents(upcoming, card.groups, now, new Set(shownPlace ? [shownPlace.uid] : [])),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [card, now]);
  return details;
}

// connpass はマークの素材が無いので、URL の文字(connpass.com/…)で分かる形のままにする
const SERVICE_MARKS: Partial<Record<ProfileService, { icon: ReactNode; label: string }>> = {
  github: { icon: <SiGithub />, label: 'GitHub' },
  x: { icon: <FaXTwitter />, label: 'X' },
  facebook: { icon: <SiFacebook />, label: 'Facebook' },
};

// プロフィールのリンクに添えるサービスのマーク。読み上げではサービスの名前
function ProfileServiceMark({ profileUrl }: { profileUrl: string }) {
  const service = getProfileService(profileUrl);
  const mark = service ? SERVICE_MARKS[service] : undefined;
  if (!mark) {
    return null;
  }
  const { icon, label } = mark;
  return (
    <Flex as={'span'} align={'center'} flexShrink={0} aria-label={label} role={'img'}>
      {icon}
    </Flex>
  );
}

// 舞台の上の見出し(カードの外の、読む人に向けた案内)
function StageSectionTitle({ children }: { children: ReactNode }) {
  return <Heading as={'h2'} fontSize={'md'} {...VOICE_HEADING_PROPS} color={'white'}>{children}</Heading>;
}

// イベント名。イベントページへ進めるときは、名前の終わりに進む矢印を添えて、押せると分かるようにする。
// 行(EventRow)全体を押せる範囲にする(LinkOverlay)。塊として置くのは、行内に置くと外側の行の高さ(1.5)に
// 引っぱられ、左の日付と1行目の高さがずれるため
function EventTitle({ event }: { event: ApiEvent }) {
  const path = buildEventPagePath(event.uid);
  if (!path) {
    return <Text fontSize={'sm'} fontWeight={'bold'} lineHeight={'short'}>{event.title}</Text>;
  }
  return (
    <LinkOverlay href={path} display={'block'} textDecoration={'none'} color={'fg.default'} _groupHover={{ textDecoration: 'underline' }}>
      <Text fontSize={'sm'} fontWeight={'bold'} lineHeight={'short'}>
        {event.title}
        <Box as={'span'} display={'inline-block'} ml={'1'} verticalAlign={'-0.15em'} color={'fg.subtle'} aria-hidden><FiArrowRight /></Box>
      </Text>
    </LinkOverlay>
  );
}

// 行の中の、イベントページへ進むのとは別のボタン(☆・カレンダーに登録)。行全体の押せる範囲より上に置く
function RowAction({ children, ...rest }: BoxProps & { children: ReactNode }) {
  return <Box position={'relative'} zIndex={1} {...rest}>{children}</Box>;
}

function EventMark({ event }: { event: ApiEvent }) {
  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const isMarked = event.uid in markedEventsData.records;
  return (
    <MarkButton isMarked={isMarked}
                label={isMarked ? `${event.title} の☆を外す` : `${event.title} に☆を付ける`}
                size={'md'}
                variant={'outline'}
                flexShrink={0}
                onToggle={() => updateMarkedEventsData((previous) => (isMarked ? unmarkEvent(previous, event.uid) : markEvent(previous, event.uid, new Date())))}
                />
  );
}

function Keywords({ event }: { event: ApiEvent }) {
  const keywords = (event.keywords ?? []).slice(0, 3);
  if (keywords.length === 0) {
    return null;
  }
  return (
    <Wrap spacing={'1'} mt={'1'}>
      {keywords.map((keyword) => (
        <WrapItem key={keyword}><Tag size={'sm'} variant={'subtle'} bg={'bg.muted'} color={'fg.secondary'} fontWeight={'normal'}>{keyword}</Tag></WrapItem>
      ))}
    </Wrap>
  );
}

// 前にもらったカードの画像は、IndexedDB から読む
function useReceivedAvatar(key: string, received: string | null | undefined): string | null {
  const [stored, setStored] = useState<string | null>(null);
  useEffect(() => {
    if (received !== undefined) {
      return;
    }
    let cancelled = false;
    getReceivedAvatars([key]).then((avatars) => {
      if (!cancelled) {
        setStored(avatars.get(key) ?? null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [key, received]);
  return received !== undefined ? received : stored;
}

function ReadingView({ card, avatar: receivedAvatar, onRemove }: { card: ReceivedCard; avatar?: string | null; onRemove: () => void }) {
  const avatar = useReceivedAvatar(receivedCardKey(card), receivedAvatar);
  // いま受け取ったばかりのカードだけ、届く演出をする(一覧から開き直したときはしない)
  const [isNew] = useState(() => receivedAvatar !== undefined);
  const [now] = useState(() => new Date());
  const details = useCardDetails(card, now);
  const livePlace = details.place && isInPlaceWindow(details.place, now) ? details.place : null;
  const receivedAt = formatReceivedAt(card.receivedAt);
  // 消すと元に戻せない(QR の期限が過ぎていると、もらい直せない)ので、押し間違いに備えて確かめる
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const cancelRemoveRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (details.place) {
      setReceivedCardPlaceTitle(receivedCardKey(card), details.place.title);
    }
  }, [card, details.place]);

  return (
    <Stack spacing={'7'}>
      <Stack spacing={'2'}>
        {isNew && <StageHeading>名刺をもらいました！</StageHeading>}
        <StageNote>
          {details.place ? `${receivedAt}、${details.place.title} の会場でもらいました` : `${receivedAt} にもらいました`}
        </StageNote>
      </Stack>

      <Box position={'relative'}>
        {isNew && <CardBurst />}
        <PaperCard className={isNew ? 'ic-deal-in' : undefined} bandHeight={'16'}>
          <Stack spacing={'6'}>
            <Flex gap={'3'} align={'flex-start'}>
              <Box mt={'-9'} borderRadius={'full'} border={'4px solid white'} bg={'white'} flexShrink={0}>
                <IntroCardAvatar name={card.name ?? ''} imageSrc={avatar} size={16} />
              </Box>
              <Box minW={0} pt={'2'}>
                {card.name && <Text fontSize={'2xl'} fontWeight={'bold'} lineHeight={'short'} noOfLines={1}>{card.name}</Text>}
                {card.profileUrl && (
                  <Link href={card.profileUrl} isExternal rel={'noopener noreferrer nofollow'} fontSize={'sm'} color={'#5b3fd1'} display={'inline-flex'} alignItems={'center'} gap={'1'} wordBreak={'break-all'} py={'1.5'}>
                    <ProfileServiceMark profileUrl={card.profileUrl} />
                    {formatProfileLabel(card.profileUrl)}<FiExternalLink aria-hidden />
                  </Link>
                )}
              </Box>
            </Flex>

            {card.groups.length > 0 && (
              <Stack spacing={'2.5'}>
                <PaperSectionLabel>よく行くコミュニティ</PaperSectionLabel>
                {details.isLoading ? <Box h={'8'} borderRadius={'full'} bg={'bg.muted'} /> : (
                  <Wrap spacing={'1.5'}>
                    {details.groups.map((group) => (
                      <WrapItem key={group.key}>
                        <HStack as={'a'} href={buildGroupPagePath(group.key)} spacing={'1.5'} h={'8'} pl={'1'} pr={'3'} borderRadius={'full'} bg={'bg.muted'} textDecoration={'none'} _hover={{ bg: 'bg.surfaceActive' }}>
                          <CommunityLogo imageUrl={group.image_url} name={group.title} size={22} />
                          <Text fontSize={'sm'} fontWeight={'bold'} color={'fg.default'} noOfLines={1}>{group.title}</Text>
                        </HStack>
                      </WrapItem>
                    ))}
                  </Wrap>
                )}
              </Stack>
            )}

            {card.events.length > 0 && (
              <Stack spacing={'1'}>
                <PaperSectionLabel>最近参加したイベント</PaperSectionLabel>
                {details.isLoading ? <Box h={'24'} borderRadius={'lg'} bg={'bg.muted'} /> : (
                  <Box as={'ul'} listStyleType={'none'} m={'0'}>
                    {details.events.map((event) => (
                      <LinkBox as={'li'} role={'group'} display={'flex'} key={event.uid} gap={'3'} py={'2.5'} borderBottom={'1px solid'} borderColor={'border.subtle'} _last={{ borderBottom: 'none', pb: '0' }}>
                        <IntroCardEventDate startedAt={event.started_at} now={now} />
                        <Box flex={'1'} minW={0}>
                          <EventTitle event={event} />
                          <Keywords event={event} />
                        </Box>
                      </LinkBox>
                    ))}
                  </Box>
                )}
              </Stack>
            )}
          </Stack>
        </PaperCard>
      </Box>

      {livePlace && (
        <Stack spacing={'2.5'} className={'ic-rise'}>
          <StageSectionTitle>いっしょに参加したイベント</StageSectionTitle>
          <LinkBox role={'group'} display={'flex'} alignItems={'center'} gap={'3'} p={'3.5'} borderRadius={'xl'} bg={'rgba(255, 209, 102, 0.12)'} border={'1px solid'} borderColor={'rgba(255, 209, 102, 0.45)'}>
            <Box flex={'1'} minW={0}><EventTitle event={livePlace} /></Box>
            <RowAction><EventMark event={livePlace} /></RowAction>
          </LinkBox>
        </Stack>
      )}

      {details.nextEvents.length > 0 && (
        <Stack spacing={'2.5'} className={'ic-rise'}>
          <StageSectionTitle>よく行くコミュニティの次のイベント</StageSectionTitle>
          <Box as={'ul'} listStyleType={'none'} m={'0'} px={'3.5'} borderRadius={'xl'} bg={'whiteAlpha.100'}>
            {details.nextEvents.map((event, index) => (
              <LinkBox as={'li'} role={'group'} display={'flex'} key={event.uid} gap={'3'} py={'3'} alignItems={'flex-start'} borderTop={index > 0 ? '1px solid' : undefined} borderColor={'whiteAlpha.200'}>
                <IntroCardEventDate startedAt={event.started_at} now={now} />
                <Box flex={'1'} minW={0}>
                  <EventTitle event={event} />
                  <RowAction mt={'2'} display={'inline-block'}><CalendarAddMenu event={event} /></RowAction>
                </Box>
                <RowAction alignSelf={'center'}><EventMark event={event} /></RowAction>
              </LinkBox>
            ))}
          </Box>
          <Text fontSize={'xs'} color={'whiteAlpha.700'}>☆を付けると、このサイトでまとめて見られます</Text>
        </Stack>
      )}

      <Stack spacing={'4'} align={'center'} textAlign={'center'} pt={'6'}>
        {/* QR を読む人の多くはこのサイトを初めて見るので、紹介文からサイトの中へ進めるようにする */}
        <Stack spacing={'1'} align={'center'}>
          <Text fontSize={'sm'} {...VOICE_TEXT_PROPS} fontWeight={'medium'} color={'whiteAlpha.800'}>
            {SITE_NAME} は、{REGION_NAME}の IT 勉強会・コミュニティのイベントをまとめたサイトです
          </Text>
          <Button as={'a'} href={'/'} variant={'link'} size={'sm'} h={'10'} px={'2'} color={'#ffc2b8'} rightIcon={<FiArrowRight aria-hidden />}>開催予定を見る</Button>
        </Stack>
        <Button as={'a'} href={INTRO_CARD_PATH} variant={'stage'} size={'lg'} rightIcon={<FiArrowRight aria-hidden />}>自分の名刺を作る</Button>
      </Stack>

      <Flex justify={'center'} gap={'3'}>
        <Button as={'a'} href={RECEIVED_CARDS_PATH} variant={'link'} size={'sm'} h={'10'} px={'2'} color={'whiteAlpha.900'} fontWeight={'normal'}>もらった名刺</Button>
        <Button as={'a'} href={'/'} variant={'link'} size={'sm'} h={'10'} px={'2'} color={'whiteAlpha.900'} fontWeight={'normal'}>トップへ</Button>
      </Flex>
      {/* 行き先のリンクと押し間違えないよう、消すボタンは並びから離して置く */}
      <Flex justify={'center'} pt={'4'}>
        <Button variant={'link'} size={'sm'} h={'10'} px={'2'} color={'#ffc2b8'} fontWeight={'normal'} onClick={() => setIsRemoveOpen(true)}>この名刺を消す</Button>
      </Flex>

      <AlertDialog isOpen={isRemoveOpen} leastDestructiveRef={cancelRemoveRef} onClose={() => setIsRemoveOpen(false)} isCentered>
        <AlertDialogOverlay />
        {/* 窓は舞台の外(portal)に出るので、舞台と同じダークの見た目を窓にも指定する。
            指定しないと、部品はダークなのに文字の色は端末のライトに従い、見出しが読めなくなる */}
        <AlertDialogContent mx={'4'} borderRadius={'2xl'} data-theme={'dark'} color={'fg.default'}>
          <AlertDialogHeader fontSize={'lg'} {...VOICE_HEADING_PROPS}>
            {card.name ? `${card.name} さんの名刺を消しますか？` : 'この名刺を消しますか？'}
          </AlertDialogHeader>
          <AlertDialogBody fontSize={'sm'} color={'fg.secondary'}>もらった名刺の一覧からも消え、元に戻せません。</AlertDialogBody>
          <AlertDialogFooter gap={'2'}>
            <Button ref={cancelRemoveRef} variant={'ghost'} borderRadius={'full'} onClick={() => setIsRemoveOpen(false)}>やめる</Button>
            <Button colorScheme={'red'} borderRadius={'full'} onClick={onRemove}>消す</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Stack>
  );
}

// 読めなかったときの、空のカードの形
function Unreadable({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <Stack spacing={'6'} align={'center'} textAlign={'center'} pt={'6'}>
      <Flex className={'ic-rise'} direction={'column'} align={'center'} justify={'center'} gap={'4'} w={'full'} minH={'15rem'} px={'6'} borderRadius={'2xl'} border={'2px dashed'} borderColor={'whiteAlpha.400'} bg={'whiteAlpha.50'}>
        <Box color={'whiteAlpha.600'}><PiCardsThreeLight size={48} aria-hidden /></Box>
        <Heading as={'h1'} fontSize={'lg'} {...VOICE_HEADING_PROPS} color={'white'}>{children}</Heading>
      </Flex>
      {action}
      <Flex gap={'3'}>
        <Button as={'a'} href={RECEIVED_CARDS_PATH} variant={'link'} size={'sm'} h={'10'} px={'2'} color={'whiteAlpha.900'} fontWeight={'normal'}>もらった名刺</Button>
        <Button as={'a'} href={'/'} variant={'link'} size={'sm'} h={'10'} px={'2'} color={'whiteAlpha.900'} fontWeight={'normal'}>トップへ</Button>
      </Flex>
    </Stack>
  );
}

function CardView() {
  useNoIndex();
  document.title = `もらった名刺 - ${SITE_NAME}`;
  const params = useParams();
  const navigate = useNavigate();
  const code = useMemo(() => normalizeCardCode(params.code ?? ''), [params.code]);
  // QR を出した日。コードは使い回されることがあるので、日付＋コードで前にもらったカードか見分ける
  const issuedOn = useMemo(() => normalizeCardDay(params.issuedOn ?? ''), [params.issuedOn]);
  const [state, setState] = useState<ReadState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!code || !issuedOn) {
      setState({ kind: 'not-found' });
      return;
    }
    // 前にもらったカードなら、サーバーに聞かずにそれを出す(期限が切れた後も開ける)
    const stored = findReceivedCard(issuedOn, code);
    if (stored) {
      setState({ kind: 'ready', card: stored });
      return;
    }
    let cancelled = false;
    setState({ kind: 'loading' });
    fetchIntroCardWithRetry(code, wait).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.kind === 'found') {
        setState({ kind: 'ready', card: addReceivedCard(issuedOn, code, result.content, new Date()), avatar: result.content.avatar });
      } else {
        setState(result.kind === 'not-found' ? { kind: 'not-found' } : { kind: 'retryable', isRateLimited: result.isRateLimited });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [code, issuedOn, attempt]);

  // 小文字で開かれたときは、URL を大文字にそろえる
  useEffect(() => {
    if (code && issuedOn && params.code !== code) {
      navigate(buildReceivedCardPath(issuedOn, code), { replace: true });
    }
  }, [code, issuedOn, params.code, navigate]);

  return (
    <IntroCardStage>
      <Box as={'main'}>
        {state.kind === 'loading' && (
          <Stack spacing={'6'} pt={'10'}>
            <Skeleton h={'24rem'} borderRadius={'2xl'} startColor={'whiteAlpha.100'} endColor={'whiteAlpha.300'} />
          </Stack>
        )}
        {state.kind === 'ready' && (
          <ReadingView card={state.card}
                       avatar={state.avatar}
                       onRemove={() => {
                         removeReceivedCard(receivedCardKey(state.card));
                         navigate(RECEIVED_CARDS_PATH);
                       }}
                       />
        )}
        {state.kind === 'not-found' && <Unreadable>この名刺は読めなくなりました</Unreadable>}
        {state.kind === 'retryable' && (
          <Unreadable action={<Button variant={'stage'} onClick={() => setAttempt(attempt + 1)}>もう一度読む</Button>}>
            {state.isRateLimited ? '少し待ってから読んでください' : '名刺を読めませんでした'}
          </Unreadable>
        )}
      </Box>
    </IntroCardStage>
  );
}

export default CardView;
