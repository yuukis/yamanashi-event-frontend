import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Heading,
  HStack,
  Stack,
  Text,
  Link,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
} from '@chakra-ui/react';
import { MiniEventCalendar } from '../components/MiniEventCalendar';
import { MonthStepButton } from '../components/MonthStepButton';
import { WidgetEventItem } from '../components/WidgetEventItem';
import {
  buildCalendarDays,
  buildEventsByDate,
  clampMonthOffset,
  getMonthOffsetRange,
  useTodayDate,
} from '../utils/calendar';
import { formatEventDateKey } from '../utils/eventAnchors';
import { fetchEvents } from '../utils/api';
import { useReportWidgetHeight } from '../utils/widgetResize';
import { extractErrorMessage } from '../utils/widgetEvents';
import { WIDGET_EVENT_ITEM_FIELDS } from '../utils/widgetFields';
import type { ApiEvent } from '../types/events';
import { SITE_NAME, SITE_URL } from '../utils/site';

type SelectedDay = {
  key: string;
  events: ApiEvent[];
};

function formatDayHeading(dayKey: string): string {
  const date = new Date(`${dayKey}T00:00:00`);
  const dayOfWeek = ['日', '月', '火', '水', '木', '金', '土'][date.getDay()];
  return `${date.getMonth() + 1}月${date.getDate()}日(${dayOfWeek})`;
}

const TOOLTIP_SUPPRESS_AFTER_CLOSE_MS = 300;

function WidgetCalendar() {
  const [requestedMonthOffset, setRequestedMonthOffset] = useState(0);
  const today = useTodayDate();
  const [events, setEvents] = useState<ApiEvent[]>([]);
  // 取得したイベントがある月の範囲だけ移動できる。
  const monthRange = useMemo(() => getMonthOffsetRange(events, today), [events, today]);
  const monthOffset = clampMonthOffset(requestedMonthOffset, monthRange);
  const monthStart = useMemo(
    () => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1),
    [today, monthOffset],
  );
  const monthLabel = monthStart.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long' });
  const todayKey = formatEventDateKey(today);
  const calendarDays = useMemo(() => buildCalendarDays(monthStart), [monthStart]);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedDay, setSelectedDay] = useState<SelectedDay | null>(null);
  const [suppressTooltips, setSuppressTooltips] = useState(false);
  const unsuppressTimeoutRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      window.clearTimeout(unsuppressTimeoutRef.current);
    };
  }, []);

  const openDay = (dayEvents: ApiEvent[], dayKey: string) => {
    window.clearTimeout(unsuppressTimeoutRef.current);
    setSuppressTooltips(true);
    setSelectedDay({ key: dayKey, events: dayEvents });
  };

  const closeDay = () => {
    setSelectedDay(null);
    unsuppressTimeoutRef.current = window.setTimeout(() => {
      setSuppressTooltips(false);
    }, TOOLTIP_SUPPRESS_AFTER_CLOSE_MS);
  };

  useEffect(() => {
    let cancelled = false;
    fetchEvents(WIDGET_EVENT_ITEM_FIELDS)
      .then((res) => {
        if (cancelled) {
          return;
        }
        setEvents(res.events);
        setErrorMessage('');
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }
        setErrorMessage(extractErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const eventsByDate = useMemo(() => buildEventsByDate(events, calendarDays), [events, calendarDays]);

  const containerRef = useRef<HTMLDivElement>(null);
  useReportWidgetHeight(containerRef);

  document.title = `${SITE_NAME} - イベントカレンダーウィジェット`;

  return (
    <Box ref={containerRef}
         bg={'white'}
         p={'4'}
         minH={'100vh'}
         display={'flex'}
         flexDirection={'column'}
         borderRadius={'md'}
         boxShadow={'inset 0 0 0 1px #e2e8f0'}
         >
      <HStack spacing={'2'} mb={'3'} flexShrink={0}>
        <MonthStepButton direction={'prev'}
                         isDisabled={monthOffset <= monthRange.min}
                         onStep={() => setRequestedMonthOffset(clampMonthOffset(monthOffset - 1, monthRange))}
                         />
        <Heading size={'sm'} flex={'1'} textAlign={'center'}>{ monthLabel }</Heading>
        <MonthStepButton direction={'next'}
                         isDisabled={monthOffset >= monthRange.max}
                         onStep={() => setRequestedMonthOffset(clampMonthOffset(monthOffset + 1, monthRange))}
                         />
      </HStack>

      <Box data-testid={'calendar-fill-wrapper'}
           flex={'1'}
           minH={0}
           display={'flex'}
           flexDirection={'column'}
           >
        <MiniEventCalendar calendarDays={calendarDays}
                            todayKey={todayKey}
                            eventsByDate={eventsByDate}
                            isLoading={isLoading}
                            errorMessage={errorMessage}
                            onDayActivate={openDay}
                            fillHeight
                            suppressTooltips={suppressTooltips}
                            />
      </Box>

      <Text fontSize={'xs'} color={'gray.400'} textAlign={'right'} mt={'4'} flexShrink={0}>
        Powered by{' '}
        <Link href={SITE_URL} isExternal color={'primary.700'}>
          {SITE_NAME}
        </Link>
      </Text>

      <Modal isOpen={!!selectedDay} onClose={closeDay} isCentered>
        <ModalOverlay />
        <ModalContent maxW={{ base: 'calc(100vw - 32px)', sm: '400px' }} maxH={'80vh'} mx={'4'}>
          <ModalHeader fontSize={'sm'} textAlign={'center'} pr={'10'}>
            { selectedDay && formatDayHeading(selectedDay.key) }
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody overflowY={'auto'} pb={'4'}>
            <Stack spacing={'1'} divider={<Box borderBottomWidth={'1px'} borderColor={'gray.100'} />}>
              {(selectedDay?.events ?? []).map((event) => <WidgetEventItem key={event.uid} event={event} />)}
            </Stack>
          </ModalBody>
        </ModalContent>
      </Modal>
    </Box>
  );
}

export default WidgetCalendar;
