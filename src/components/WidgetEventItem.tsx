import { useSyncExternalStore } from 'react';
import {
  Box,
  HStack,
  Stack,
  Text,
  Badge,
  Link,
  Skeleton,
  SkeletonCircle,
} from '@chakra-ui/react';
import { subscribeNow, getNow } from '../utils/nowTicker';
import { isEventNew } from '../utils/newEventTracking';
import { subscribeTrackingData, getTrackingDataSnapshot } from '../utils/newEventTrackingStore';
import { formatEventDateKey } from '../utils/eventAnchors';
import type { ApiEvent } from '../types/events';
import { DayOfWeek } from './DayOfWeek';
import { buildEmbeddedEventLink } from '../utils/eventPage';
import { getEventPlace } from '../utils/eventPlace';

const DAY_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

type WidgetEventItemProps = {
  event: ApiEvent;
};

export function WidgetEventItem({ event }: WidgetEventItemProps) {
  const now = useSyncExternalStore(subscribeNow, getNow);
  const trackingData = useSyncExternalStore(subscribeTrackingData, getTrackingDataSnapshot);

  const start_date = new Date(event.started_at);
  const end_date = new Date(event.ended_at);
  const now_year = now.getFullYear();
  const start_year = start_date.getFullYear();
  const start_month = start_date.getMonth() + 1;
  const start_day = start_date.getDate();
  const start_dow = DAY_OF_WEEK[start_date.getDay()];
  const start_time = start_date.getHours() + ':' + ('0' + start_date.getMinutes()).slice(-2);
  const is_today = formatEventDateKey(start_date) === formatEventDateKey(now);
  const has_ended = now.getTime() > end_date.getTime();
  const is_ongoing = now.getTime() >= start_date.getTime() && !has_ended;
  const is_new = isEventNew(trackingData, event, now);

  // 場所はサイトのカードと同じく「市町村名 · 会場名」。住所と地図はリンク先のイベントのページで見られる
  const { placeText } = getEventPlace(event);
  const eventLink = buildEmbeddedEventLink(event);

  return (
    <HStack p={'2'} align={'flex-start'} spacing={'3'} data-widget-event-item>
      {/* 日付の書き方はサイトの1行表示のカード(EventListRow)とそろえる */}
      <Stack spacing={'0.5'} minW={'3.2rem'} flexShrink={0} color={'fg.default'} sx={{ fontVariantNumeric: 'tabular-nums' }}>
        {now_year !== start_year && (
          <Text fontSize={'xs'} color={'fg.muted'} lineHeight={'1'}>{ start_year }年</Text>
        )}
        <Text fontSize={'xl'} fontFamily={'date'} fontWeight={'extrabold'} lineHeight={'1.1'} letterSpacing={'tight'}>
          { start_month }
          <Text as={'span'} fontFamily={'body'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
          { start_day }
        </Text>
        {/* 曜日はサイトのカードと同じく括弧なしで、週末だけ色を付ける */}
        <Text fontSize={'xs'} color={'fg.muted'} whiteSpace={'nowrap'}><DayOfWeek dayOfWeek={start_dow} /> { start_time }〜</Text>
        {(is_today || is_ongoing) && !has_ended ? (
          <Badge bg={'bg.impactSubtle'}
                 color={'fg.impact'}
                 border={'1px solid'}
                 borderColor={'impact.500'}
                 fontSize={'xs'}
                 fontWeight={'bold'}
                 w={'fit-content'}
                 mt={'1'}
                 >
            { is_ongoing ? '開催中' : '本日開催' }
          </Badge>
        ) : is_new ? (
          <Badge bg={'bg.purpleSubtle'}
                 color={'fg.purple'}
                 border={'1px solid'}
                 borderColor={'purple.500'}
                 fontSize={'xs'}
                 fontWeight={'bold'}
                 w={'fit-content'}
                 mt={'1'}
                 >
            NEW
          </Badge>
        ) : null}
      </Stack>
      <Box minW={0} flex={'1'}>
        <Text fontSize={'sm'} fontWeight={'bold'} noOfLines={2}>
          {eventLink ? (
            <Link href={eventLink} color={'fg.primarySoft'} isExternal>{ event.title }</Link>
          ) : event.title}
        </Text>
        {placeText && (
          <Text fontSize={'xs'} color={'fg.muted'} noOfLines={1}>{ placeText }</Text>
        )}
        {event.group_name ? (
          <Text fontSize={'xs'} color={'fg.subtle'} noOfLines={1}>{ event.group_name }</Text>
        ) : event.owner_name ? (
          <Text fontSize={'xs'} color={'fg.subtle'} noOfLines={1}>{ event.owner_name }</Text>
        ) : null}
      </Box>
    </HStack>
  );
}

export function WidgetEventSkeleton() {
  return (
    <HStack p={'2'} spacing={'3'}>
      <Stack spacing={'1'} minW={'3.2rem'}>
        <Skeleton height={'1.5rem'} width={'2.5rem'} />
        <Skeleton height={'0.75rem'} width={'3rem'} />
      </Stack>
      <Stack spacing={'1'} flex={'1'}>
        <Skeleton height={'0.875rem'} width={'80%'} />
        <HStack>
          <SkeletonCircle size={'0.75rem'} />
          <Skeleton height={'0.75rem'} width={'40%'} />
        </HStack>
      </Stack>
    </HStack>
  );
}

export function WidgetEventEmpty() {
  return (
    <Box p={'2'}>
      <Text fontSize={'sm'} color={'fg.subtle'}>イベントはありません</Text>
    </Box>
  );
}

export function WidgetEventError({ message }: { message?: string }) {
  return (
    <Box p={'2'} color={'impact.500'}>
      <Text fontSize={'sm'} fontWeight={'bold'}>イベント情報の取得に失敗しました</Text>
      {message && (
        <Text fontSize={'xs'}>{ message }</Text>
      )}
    </Box>
  );
}
