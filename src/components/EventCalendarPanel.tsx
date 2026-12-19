import { useMemo, useState, type ReactNode } from 'react';
import { Box, HStack, IconButton, Link, Stack, Text } from '@chakra-ui/react';
import { ChevronLeftIcon, ChevronRightIcon } from '@chakra-ui/icons';
import { MiniEventCalendar } from './MiniEventCalendar';
import {
  buildCalendarDays,
  buildEventsByDate,
  clampMonthOffset,
  getMonthOffsetRange,
  useTodayDate,
} from '../utils/calendar';
import { formatEventDateKey, getEventDateAnchorId } from '../utils/eventAnchors';
import { jumpToAnchor } from '../utils/hashScroll';
import type { ApiEvent } from '../types/events';

type EventCalendarPanelProps = {
  events: ApiEvent[];
  // 月を移動できる範囲を決めるイベント。絞り込みで events が減っても
  // 範囲が変わらないよう、一覧に読み込んだ全イベントを渡す。省略時は events。
  rangeEvents?: ApiEvent[];
  isLoading: boolean;
  errorMessage: string;
  onDayActivate?: (dayKey: string) => void;
  // 絞り込み中の表示など、月見出しの下に置く要素。
  notice?: ReactNode;
};

export function EventCalendarPanel({
  events,
  rangeEvents,
  isLoading,
  errorMessage,
  onDayActivate,
  notice,
}: EventCalendarPanelProps) {
  const today = useTodayDate();
  const [requestedMonthOffset, setRequestedMonthOffset] = useState(0);
  const monthRange = useMemo(
    () => getMonthOffsetRange(rangeEvents ?? events, today),
    [events, rangeEvents, today],
  );
  const monthOffset = clampMonthOffset(requestedMonthOffset, monthRange);
  const monthStart = useMemo(
    () => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1),
    [monthOffset, today],
  );
  const monthLabel = monthStart.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long' });
  const calendarDays = useMemo(() => buildCalendarDays(monthStart), [monthStart]);
  const eventsByDate = useMemo(() => buildEventsByDate(events, calendarDays), [calendarDays, events]);
  const isAtEarliestMonth = monthOffset <= monthRange.min;
  // 一覧に無い過去は年別アーカイブにある。表示中の最初の月の前月が属する年へ案内する。
  const archiveYear = new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1).getFullYear();

  return (
    <Box as={'section'}
         aria-label={'イベントカレンダー'}
         bg={'bg.surface'}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={'xl'}
         p={'4'}
         >
      <Stack spacing={'3'}>
        <HStack spacing={'2'}>
          <IconButton aria-label={'前月を表示'}
                      icon={<ChevronLeftIcon />}
                      size={'xs'}
                      variant={'ghost'}
                      isDisabled={isAtEarliestMonth}
                      onClick={() => setRequestedMonthOffset(clampMonthOffset(monthOffset - 1, monthRange))}
                      />
          <Text flex={'1'} textAlign={'center'} fontWeight={'bold'}>{monthLabel}</Text>
          <IconButton aria-label={'次月を表示'}
                      icon={<ChevronRightIcon />}
                      size={'xs'}
                      variant={'ghost'}
                      isDisabled={monthOffset >= monthRange.max}
                      onClick={() => setRequestedMonthOffset(clampMonthOffset(monthOffset + 1, monthRange))}
                      />
        </HStack>
        {notice}
        <MiniEventCalendar calendarDays={calendarDays}
                           todayKey={formatEventDateKey(today)}
                           eventsByDate={eventsByDate}
                           isLoading={isLoading}
                           errorMessage={errorMessage}
                           onDayActivate={(_dayEvents, dayKey) => (onDayActivate ? onDayActivate(dayKey) : jumpToAnchor(getEventDateAnchorId(dayKey)))}
                           />
        {isAtEarliestMonth && !isLoading && !errorMessage && (
          <Link href={`/events/${archiveYear}`}
                fontSize={'xs'}
                color={'fg.primary'}
                textAlign={'right'}
                textDecoration={'none'}
                >
            これより前は {archiveYear}年のアーカイブへ →
          </Link>
        )}
      </Stack>
    </Box>
  );
}
