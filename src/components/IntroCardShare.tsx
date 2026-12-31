import { useEffect, useState } from 'react';
import { Badge, Box, Button, Flex, HStack, Radio, RadioGroup, Stack, Text } from '@chakra-ui/react';
import { QRCodeSVG } from 'qrcode.react';
import { CommunityLogo } from './CommunityLogo';
import { IntroCardAvatar } from './IntroCardAvatar';
import { IntroCardEventDate, PaperCard, StageHeading } from './IntroCardStage';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { normalizeIntroCardName } from '../utils/introCard';
import { buildIntroCardUrl, formatPlaceTime, formatRemaining, getRemainingRatio, type PlaceCandidate, type PlaceTiming } from '../utils/introCardShare';
import { useWakeLock } from '../utils/wakeLock';
import type { ApiEvent, ApiGroup } from '../types/events';

// 夜空の上の丸。選んでいない丸も見えるよう、縁を明るくする。選んだ丸は、選んだ行の縁と同じ桃色。
// Radio の sx は外側でなく丸そのもの(chakra-radio__control)に付く
const RADIO_SX = {
  borderColor: 'whiteAlpha.700',
  '&[data-checked], &[data-checked]:hover': { borderColor: '#ff9a8b', bg: '#ff9a8b', color: '#2a1f5c' },
};

// 「どれにも参加していない」の値
export const NO_PLACE = 'none';

const TIMING_LABELS: Record<PlaceTiming, { label: string; colorScheme: string }> = {
  ended: { label: '終了', colorScheme: 'gray' },
  live: { label: '開催中', colorScheme: 'green' },
  soon: { label: 'まもなく', colorScheme: 'orange' },
};

type PlacePickerProps = {
  candidates: PlaceCandidate<ApiEvent>[];
  now: Date;
  isIssuing: boolean;
  onSubmit: (placeUid: string | null) => void;
  onBack: () => void;
  // はじめから選んでおく会(トップページの入口から、開催中の★の会を渡されたとき)。ほかにも選び直せる
  initialPlaceUid?: string | null;
};

// いま参加しているイベントを選ぶ。はじめは何も選ばず(入口から会を渡されたときはその会)、選ぶまで QR は出せない
export function IntroCardPlacePicker({ candidates, now, isIssuing, onSubmit, onBack, initialPlaceUid = null }: PlacePickerProps) {
  const [value, setValue] = useState<string | null>(() => (candidates.some(({ event }) => event.uid === initialPlaceUid) ? initialPlaceUid : null));
  return (
    <Stack spacing={'6'}>
      <StageHeading as={'h2'}>いま参加している<br />イベントは？</StageHeading>
      <RadioGroup value={value ?? undefined} onChange={setValue}>
        <Stack spacing={'2'}>
          {[...candidates.map(({ event, timing }) => ({ key: event.uid, event, timing })), { key: NO_PLACE, event: null, timing: null }].map(({ key, event, timing }, index) => (
            <Box as={'label'}
                 key={key}
                 className={'ic-rise'}
                 style={{ animationDelay: `${0.08 * index}s` }}
                 display={'flex'}
                 alignItems={'flex-start'}
                 gap={'3'}
                 p={'3.5'}
                 bg={value === key ? 'whiteAlpha.200' : 'whiteAlpha.100'}
                 border={'1px solid'}
                 borderColor={value === key ? '#ff9a8b' : 'whiteAlpha.300'}
                 boxShadow={value === key ? '0 0 0 3px rgba(255, 154, 139, 0.25)' : undefined}
                 borderRadius={'xl'}
                 cursor={'pointer'}
                 transition={'background 0.15s, border-color 0.15s, box-shadow 0.15s'}
                 _hover={{ bg: 'whiteAlpha.200' }}
                 >
              {/* 丸は、右の1行目(日付・イベント名)の高さにそろえる */}
              <Radio value={key} sx={RADIO_SX} mt={'0.5'} />
              {event && timing ? (
                <>
                  <IntroCardEventDate startedAt={event.started_at} now={now} time={formatPlaceTime(event.started_at)} />
                  <Box minW={0} flex={'1'}>
                    <Text fontSize={'sm'} fontWeight={'bold'} color={'white'} lineHeight={'short'} noOfLines={2}>{event.title}</Text>
                    <Badge colorScheme={TIMING_LABELS[timing].colorScheme} variant={'subtle'} mt={'1.5'}>{TIMING_LABELS[timing].label}</Badge>
                  </Box>
                </>
              ) : (
                <Text fontSize={'sm'} fontWeight={'bold'} color={'white'} lineHeight={'short'}>どれにも参加していない</Text>
              )}
            </Box>
          ))}
        </Stack>
      </RadioGroup>
      <Stack spacing={'3'}>
        <Button variant={'stage'} size={'lg'} isDisabled={value === null} isLoading={isIssuing} onClick={() => onSubmit(value === NO_PLACE ? null : value)}>
          QR を出す
        </Button>
        <Button variant={'ghost'} onClick={onBack} fontWeight={'normal'} color={'whiteAlpha.800'} alignSelf={'center'} borderRadius={'full'}>名刺に戻る</Button>
      </Stack>
    </Stack>
  );
}

// 1秒ごとの時刻。残り時間の表示に使う
function useSecondTicker(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

type ShowCardProps = {
  name: string;
  avatar: string | null;
  groups: ApiGroup[];
  place: ApiEvent | null;
  code: string;
  // QR を出した日「20261231」。QR の URL に入れる
  issuedOn: string;
  expiresAt: string;
  isIssuing: boolean;
  onReissue: () => void;
  onBack: () => void;
};

// 残り時間の帯。残り1分を切ったら色を変える
function RemainingBar({ ratio }: { ratio: number }) {
  return (
    <Box w={'full'} h={'1.5'} bg={'bg.muted'} borderRadius={'full'} overflow={'hidden'} aria-hidden>
      <Box className={`ic-timer${ratio > 0.1 ? ' ic-band' : ''}`} h={'full'} w={`${ratio * 100}%`} bg={ratio > 0.1 ? undefined : 'impact.500'} borderRadius={'full'} />
    </Box>
  );
}

// 相手に向ける画面。カードが裏返って、大きな QR と残り時間の面が出る。
// 画面の文は、のぞきこんで読む相手に向けて書く
export function IntroCardShow({ name, avatar, groups, place, code, issuedOn, expiresAt, isIssuing, onReissue, onBack }: ShowCardProps) {
  useWakeLock();
  const now = useSecondTicker();
  const remaining = formatRemaining(expiresAt, now);
  const ratio = getRemainingRatio(expiresAt, now);
  const displayName = normalizeIntroCardName(name);

  return (
    <Stack spacing={'5'}>
      <Box className={'ic-flip'}>
        <Box className={'ic-flip-inner'}>
          {/* 表の面。裏返る前に一瞬だけ見える */}
          <Box className={'ic-flip-face ic-flip-front'} aria-hidden>
            <PaperCard h={'full'} bandHeight={'24'}>
              <Flex direction={'column'} align={'center'} gap={'3'} mt={'-12'}>
                <Box borderRadius={'full'} border={'4px solid white'}>
                  <IntroCardAvatar name={displayName} imageSrc={avatar} size={20} />
                </Box>
                {displayName && <Text fontSize={'2xl'} fontWeight={'bold'}>{displayName}</Text>}
                {groups.length > 0 && (
                  <HStack spacing={'1.5'}>
                    {groups.map((group) => <CommunityLogo key={group.key} imageUrl={group.image_url} name={group.title} size={32} />)}
                  </HStack>
                )}
              </Flex>
            </PaperCard>
          </Box>

          <Box className={'ic-flip-face ic-flip-back'}>
            <PaperCard bandHeight={'12'}>
              {/* アイコンだけを帯にかけ、名前は帯の下から始める(作る画面・読む画面と同じ形) */}
              <Flex gap={'3'} align={'flex-start'}>
                <Box mt={'-7'} borderRadius={'full'} border={'4px solid white'} bg={'white'} flexShrink={0}>
                  <IntroCardAvatar name={displayName} imageSrc={avatar} size={12} />
                </Box>
                <Box minW={0} pt={'2'}>
                  {displayName && <Text fontSize={'lg'} fontWeight={'bold'} lineHeight={'short'} noOfLines={1}>{displayName}</Text>}
                  {place && <Text fontSize={'xs'} color={'fg.muted'} noOfLines={1}>{place.title} の会場で</Text>}
                </Box>
              </Flex>
              <Flex direction={'column'} align={'center'} gap={'4'} pt={'5'}>
                <Box opacity={remaining ? 1 : 0.12} aria-hidden={!remaining} transition={'opacity 0.3s'}>
                  <QRCodeSVG value={buildIntroCardUrl(issuedOn, code)} size={232} marginSize={2} title={remaining ? '名刺の QR コード' : undefined} />
                </Box>
                {remaining ? (
                  <Stack spacing={'2'} w={'full'} maxW={'232px'} align={'center'}>
                    <Text fontSize={'md'} {...VOICE_HEADING_PROPS} color={'fg.default'}>スマホのカメラで読んでください</Text>
                    <RemainingBar ratio={ratio} />
                    <Text fontSize={'xs'} color={'fg.muted'} aria-live={'off'}>
                      あと <Text as={'span'} fontWeight={'bold'} color={'fg.default'} sx={{ fontVariantNumeric: 'tabular-nums' }}>{remaining}</Text>
                    </Text>
                    {/* カメラで読めないときに、もらった名刺の画面の「コードで開く」へ伝えるコード */}
                    <Text fontSize={'xs'} color={'fg.muted'} pt={'1'}>
                      コード <Text as={'span'} data-testid={'intro-card-code'} fontSize={'md'} fontWeight={'bold'} color={'fg.default'} letterSpacing={'0.18em'} ml={'1'}>{code}</Text>
                    </Text>
                  </Stack>
                ) : (
                  <Button variant={'primary'} isLoading={isIssuing} onClick={onReissue}>QR を出し直す</Button>
                )}
              </Flex>
            </PaperCard>
          </Box>
        </Box>
      </Box>
      <Button variant={'ghost'} onClick={onBack} fontWeight={'normal'} color={'whiteAlpha.800'} alignSelf={'center'} borderRadius={'full'}>名刺に戻る</Button>
    </Stack>
  );
}
