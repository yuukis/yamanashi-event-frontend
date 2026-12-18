import { useMemo, useState } from 'react';
import { Box, HStack, IconButton, Stack, Text } from '@chakra-ui/react';
import { ChevronLeftIcon, ChevronRightIcon } from '@chakra-ui/icons';
import { MiniEventCalendar } from './MiniEventCalendar';
import { ICalendarSubscribe } from './Site';
import { buildCalendarDays, buildEventsByDate, useTodayDate } from '../utils/calendar';
import { formatEventDateKey, getEventDateAnchorId } from '../utils/eventAnchors';
import { jumpToAnchor } from '../utils/hashScroll';
import type { ApiEvent } from '../types/events';

type EventCalendarPanelProps = {
  events: ApiEvent[];
  isLoading: boolean;
  errorMessage: string;
  onDayActivate?: (dayKey: string) => void;
};

export function EventCalendarPanel({ events, isLoading, errorMessage, onDayActivate }: EventCalendarPanelProps) {
  const today = useTodayDate();
  const [monthOffset, setMonthOffset] = useState(0);
  const [isIcalExpanded, setIsIcalExpanded] = useState(false);
  const monthStart = useMemo(
    () => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1),
    [monthOffset, today],
  );
  const monthLabel = monthStart.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long' });
  const calendarDays = useMemo(() => buildCalendarDays(monthStart), [monthStart]);
  const eventsByDate = useMemo(() => buildEventsByDate(events, calendarDays), [calendarDays, events]);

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
                      onClick={() => setMonthOffset((current) => current - 1)}
                      />
          <Text flex={'1'} textAlign={'center'} fontWeight={'bold'}>{monthLabel}</Text>
          <IconButton aria-label={'次月を表示'}
                      icon={<ChevronRightIcon />}
                      size={'xs'}
                      variant={'ghost'}
                      onClick={() => setMonthOffset((current) => current + 1)}
                      />
        </HStack>
        <MiniEventCalendar calendarDays={calendarDays}
                           todayKey={formatEventDateKey(today)}
                           eventsByDate={eventsByDate}
                           isLoading={isLoading}
                           errorMessage={errorMessage}
                           onDayActivate={(_dayEvents, dayKey) => (onDayActivate ? onDayActivate(dayKey) : jumpToAnchor(getEventDateAnchorId(dayKey)))}
                           />
        <ICalendarSubscribe isExpanded={isIcalExpanded} onExpand={() => setIsIcalExpanded(true)} />
      </Stack>
    </Box>
  );
}
