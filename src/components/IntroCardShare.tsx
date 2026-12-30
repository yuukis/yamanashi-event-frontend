import { useEffect, useState } from 'react';
import { Badge, Box, Button, Flex, HStack, Radio, RadioGroup, Stack, Text, Wrap, WrapItem } from '@chakra-ui/react';
import { QRCodeSVG } from 'qrcode.react';
import { CommunityLogo } from './CommunityLogo';
import { DayOfWeek } from './DayOfWeek';
import { IntroCardAvatar } from './IntroCardAvatar';
import { VOICE_HEADING_PROPS, VOICE_TEXT_PROPS } from '../voiceText';
import { formatCardEventDate, normalizeIntroCardName } from '../utils/introCard';
import { buildIntroCardUrl, formatPlaceStart, formatRemaining, type PlaceCandidate, type PlaceTiming } from '../utils/introCardShare';
import { useWakeLock } from '../utils/wakeLock';
import type { ApiEvent, ApiGroup, EventWithGroup } from '../types/events';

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
};

// いま参加しているイベントを選ぶ。はじめは何も選ばず、選ぶまで QR は出せない
export function IntroCardPlacePicker({ candidates, now, isIssuing, onSubmit, onBack }: PlacePickerProps) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Stack spacing={'5'}>
      <Text as={'h2'} fontSize={'xl'} {...VOICE_HEADING_PROPS} color={'fg.default'}>いま参加しているイベントは？</Text>
      <RadioGroup value={value ?? undefined} onChange={setValue}>
        <Stack spacing={'2'}>
          {[...candidates.map(({ event, timing }) => ({ key: event.uid, event, timing })), { key: NO_PLACE, event: null, timing: null }].map(({ key, event, timing }) => (
            <Box as={'label'}
                 key={key}
                 display={'flex'}
                 alignItems={'center'}
                 gap={'3'}
                 p={'3'}
                 bg={'bg.surface'}
                 border={'1px solid'}
                 borderColor={value === key ? 'fg.primary' : 'border.default'}
                 borderRadius={'xl'}
                 cursor={'pointer'}
                 >
              <Radio value={key} />
              {event && timing ? (
                <Box minW={0}>
                  <HStack spacing={'2'} fontSize={'xs'} color={'fg.muted'}>
                    <Badge colorScheme={TIMING_LABELS[timing].colorScheme} variant={'subtle'}>{TIMING_LABELS[timing].label}</Badge>
                    <Text as={'span'} fontWeight={'bold'}>{formatPlaceStart(event.started_at, now)}</Text>
                  </HStack>
                  <Text fontSize={'sm'} fontWeight={'bold'} lineHeight={'short'} mt={'1'} noOfLines={2}>{event.title}</Text>
                </Box>
              ) : (
                <Text fontSize={'sm'} fontWeight={'bold'}>どれにも参加していない</Text>
              )}
            </Box>
          ))}
        </Stack>
      </RadioGroup>
      <Stack spacing={'2'}>
        <Button variant={'primary'} size={'lg'} isDisabled={value === null} isLoading={isIssuing} onClick={() => onSubmit(value === NO_PLACE ? null : value)}>
          QR を出す
        </Button>
        <Button variant={'ghost'} size={'sm'} onClick={onBack} fontWeight={'normal'}>カードに戻る</Button>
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
  events: EventWithGroup[];
  place: ApiEvent | null;
  code: string;
  expiresAt: string;
  isIssuing: boolean;
  onReissue: () => void;
  onBack: () => void;
};

// 相手に向ける画面。カードの中身と、大きな QR と残り時間
export function IntroCardShow({ name, avatar, groups, events, place, code, expiresAt, isIssuing, onReissue, onBack }: ShowCardProps) {
  useWakeLock();
  const now = useSecondTicker();
  const remaining = formatRemaining(expiresAt, now);
  const displayName = normalizeIntroCardName(name);

  return (
    <Stack spacing={'5'}>
      <Stack spacing={'4'} bg={'bg.surface'} borderRadius={'2xl'} boxShadow={'md'} p={{ base: '4', md: '5' }}>
        <Flex gap={'3'} align={'center'}>
          <IntroCardAvatar name={displayName} imageSrc={avatar} />
          <Box minW={0}>
            {displayName && <Text fontSize={'lg'} fontWeight={'bold'} noOfLines={1}>{displayName}</Text>}
            {place && <Text fontSize={'xs'} color={'fg.muted'} noOfLines={1}>{place.title} の会場で</Text>}
          </Box>
        </Flex>
        {groups.length > 0 && (
          <Wrap spacing={'1.5'}>
            {groups.map((group) => (
              <WrapItem key={group.key}>
                <HStack spacing={'1.5'} h={'7'} pl={'1'} pr={'2.5'} borderRadius={'full'} bg={'bg.muted'}>
                  <CommunityLogo imageUrl={group.image_url} name={group.title} size={20} />
                  <Text fontSize={'xs'} fontWeight={'bold'} noOfLines={1}>{group.title}</Text>
                </HStack>
              </WrapItem>
            ))}
          </Wrap>
        )}
        {events.length > 0 && (
          <Box as={'ul'} listStyleType={'none'} m={'0'}>
            {events.map((event) => {
              const { date, dayOfWeek } = formatCardEventDate(event.started_at);
              return (
                <Flex as={'li'} key={event.uid} gap={'2'} py={'1'} fontSize={'xs'}>
                  <Text flexShrink={0} w={'5.5rem'} whiteSpace={'nowrap'} color={'fg.muted'}>
                    {date}(<DayOfWeek dayOfWeek={dayOfWeek} />)
                  </Text>
                  <Text fontWeight={'bold'} noOfLines={1}>{event.title}</Text>
                </Flex>
              );
            })}
          </Box>
        )}
        <Flex direction={'column'} align={'center'} gap={'3'} pt={'2'}>
          <Box p={'3'} bg={'white'} borderRadius={'xl'} opacity={remaining ? 1 : 0.15} aria-hidden={!remaining}>
            <QRCodeSVG value={buildIntroCardUrl(code)} size={220} title={remaining ? 'カードの QR コード' : undefined} />
          </Box>
          {remaining ? (
            <Text fontSize={'sm'} color={'fg.muted'} {...VOICE_TEXT_PROPS} fontWeight={'medium'} aria-live={'off'}>
              あと <Text as={'span'} fontWeight={'bold'} color={'fg.default'}>{remaining}</Text>
            </Text>
          ) : (
            <Button variant={'primary'} isLoading={isIssuing} onClick={onReissue}>QR を出し直す</Button>
          )}
        </Flex>
      </Stack>
      <Button variant={'ghost'} size={'sm'} onClick={onBack} fontWeight={'normal'}>カードに戻る</Button>
    </Stack>
  );
}
