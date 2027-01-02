import { useMemo, useState, type ReactNode } from 'react';
import { Box, HStack, Link, Stack, Text } from '@chakra-ui/react';
import { MiniEventCalendar } from './MiniEventCalendar';
import { MonthStepButton } from './MonthStepButton';
import {
  buildCalendarDays,
  buildEventsByDate,
  clampMonthOffset,
  getMonthOffsetRange,
  useTodayDate,
} from '../utils/calendar';
import { formatEventDateKey, getEventDateAnchorId } from '../utils/eventAnchors';
import { jumpToAnchor } from '../utils/hashScroll';
import { buildYearArchivePath, type YearArchiveFilter } from '../utils/yearArchive';
import type { ApiEvent } from '../types/events';
import { FiArrowRight } from 'react-icons/fi';
import { sendMetric } from '../utils/metrics';

type EventCalendarPanelProps = {
  events: ApiEvent[];
  // 月を移動できる範囲を決めるイベント。絞り込みで events が減っても
  // 範囲が変わらないよう、一覧に読み込んだ全イベントを渡す。省略時は events。
  rangeEvents?: ApiEvent[];
  isLoading: boolean;
  errorMessage: string;
  // 絞り込み中の表示など、月見出しの下に置く要素。
  notice?: ReactNode;
  // 年別アーカイブへ案内するときに引き継ぐ絞り込み条件。
  archiveFilter?: YearArchiveFilter;
};

export function EventCalendarPanel({
  events,
  rangeEvents,
  isLoading,
  errorMessage,
  notice,
  archiveFilter,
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
  // 一覧に無い過去は年別アーカイブにある。一覧のデータは月の途中から始まることも
  // あるため、最初の月そのものを含む年(=その月の前半とそれより前の月を持つ年)へ案内する。
  const archiveYear = monthStart.getFullYear();

  return (
    <Box as={'section'}
         aria-label={'イベントカレンダー'}
         // 押せない囲みなので枠線のない淡い地にする(押せるのは中の日付と月送りだけ)
         bg={'bg.tint'}
         borderRadius={'xl'}
         p={'4'}
         >
      <Stack spacing={'3'}>
        <HStack spacing={'2'}>
          <MonthStepButton direction={'prev'}
                           variant={'ghost'}
                           isDisabled={isAtEarliestMonth}
                           onStep={() => setRequestedMonthOffset(clampMonthOffset(monthOffset - 1, monthRange))}
                           />
          <Text flex={'1'} textAlign={'center'} fontWeight={'bold'}>{monthLabel}</Text>
          <MonthStepButton direction={'next'}
                           variant={'ghost'}
                           isDisabled={monthOffset >= monthRange.max}
                           onStep={() => setRequestedMonthOffset(clampMonthOffset(monthOffset + 1, monthRange))}
                           />
        </HStack>
        {notice}
        <MiniEventCalendar calendarDays={calendarDays}
                           todayKey={formatEventDateKey(today)}
                           eventsByDate={eventsByDate}
                           isLoading={isLoading}
                           errorMessage={errorMessage}
                           onDayActivate={(_dayEvents, dayKey) => {
                             sendMetric({ action: 'calendar', place: 'sidebar-day' });
                             jumpToAnchor(getEventDateAnchorId(dayKey));
                           }}
                           plainEmptyDays
                           showMarks
                           />
        {isAtEarliestMonth && !isLoading && !errorMessage && (
          <Link href={buildYearArchivePath(archiveYear, archiveFilter)}
                display={'inline-flex'}
                alignItems={'center'}
                alignSelf={'flex-end'}
                gap={'1'}
                fontSize={'xs'}
                color={'fg.primary'}
                textDecoration={'none'}
                >
            これより前は {archiveYear}年のアーカイブへ <FiArrowRight aria-hidden />
          </Link>
        )}
      </Stack>
    </Box>
  );
}
