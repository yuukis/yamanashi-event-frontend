import { useSyncExternalStore } from 'react';
import { Box, Grid, SimpleGrid, Center, Stack, Text, Tooltip } from '@chakra-ui/react';
import { StarFill } from '@chakra-icons/bootstrap';
import { subscribeMarkedEvents, getMarkedEventsSnapshot } from '../utils/markedEventsStore';
import type { CalendarDay } from '../utils/calendar';

type MiniEventCalendarEvent = {
  uid: string;
  title: string;
  started_at: string;
};

type MiniEventCalendarProps<T extends MiniEventCalendarEvent> = {
  calendarDays: CalendarDay[];
  todayKey: string;
  eventsByDate: Map<string, T[]>;
  isLoading: boolean;
  errorMessage: string;
  onDayActivate?: (dayEvents: T[], dayKey: string) => void;
  fillHeight?: boolean;
  suppressTooltips?: boolean;
  // 押した日を一覧で出す使い方(ヘッダーのふきだしのスマホ表示)で、選んでいる日。
  // 渡さない使い方では、日付は押すとすぐ移動するボタンのまま。
  selectedDayKey?: string | null;
  // サイトの中で使うカレンダー(トップページのサイドバー・ヘッダーのふきだし)。押せない
  // イベントのない日は白い地と枠を出さず数字だけにし、白い地に枠は押せる日だけにする。
  // イベントのある日は淡い地にとけないよう、淡い地用の濃い緑にする(白いふきだしでもそろえる)。
  // よそのサイトに埋め込むブログパーツでは使わない。
  plainEmptyDays?: boolean;
  // 星を付けたイベントのある日に、右上の角をしおりのように染める(サイトの中のカレンダーだけ)。
  // ふきだしの一覧や説明では、星を付けたイベントに星を添える。
  // 星はこの端末の記録なので、よそのサイトに埋め込むブログパーツでは出さない。
  showMarks?: boolean;
};

const WEEK_DAYS = ['日', '月', '火', '水', '木', '金', '土'];
const WEEK_COUNT = 6;

export function MiniEventCalendar<T extends MiniEventCalendarEvent>({
  calendarDays,
  todayKey,
  eventsByDate,
  isLoading,
  errorMessage,
  onDayActivate,
  fillHeight = false,
  suppressTooltips = false,
  selectedDayKey,
  plainEmptyDays = false,
  showMarks = false,
}: MiniEventCalendarProps<T>) {
  const isSelectable = selectedDayKey !== undefined;
  const markedRecords = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot).records;
  const isMarked = (event: T) => showMarks && event.uid in markedRecords;

  return (
    <Stack spacing={'2'} flex={fillHeight ? '1' : undefined} minH={0}>
      <SimpleGrid columns={7} spacing={'1'} flexShrink={0}>
        {WEEK_DAYS.map((day, index) => (
          <Center key={day}
                  h={'6'}
                  fontSize={'xs'}
                  color={index === 0 ? 'fg.impact' : index === 6 ? 'fg.primarySoft' : 'fg.subtle'}
                  >
            {day}
          </Center>
        ))}
      </SimpleGrid>
      <Grid templateColumns={'repeat(7, 1fr)'}
            templateRows={fillHeight ? `repeat(${WEEK_COUNT}, 1fr)` : undefined}
            gap={'1'}
            flex={fillHeight ? '1' : undefined}
            minH={0}
            >
        {calendarDays.map((day) => {
          const dayEvents = eventsByDate.get(day.key) ?? [];
          const hasEvent = dayEvents.length > 0;
          const hasMarked = dayEvents.some(isMarked);
          const isActivatable = hasEvent && !!onDayActivate;
          const isToday = day.key === todayKey;
          const isSelected = isSelectable && day.key === selectedDayKey;
          const isPlain = plainEmptyDays && !hasEvent;
          const eventBg = plainEmptyDays ? 'bg.secondaryOnTint' : 'bg.secondaryMuted';
          const bg = hasEvent ? eventBg : isPlain ? 'transparent' : 'bg.surface';
          // 淡い地では前後の月の数字が地や緑にとけるので、今月より薄いまま一段・二段濃くする
          const outsideColor = plainEmptyDays ? (hasEvent ? 'fg.subtle' : 'fg.faint') : 'border.strong';
          const todayColor = plainEmptyDays && hasEvent ? 'fg.impactOnGreen' : 'fg.impact';
          const color = isToday ? todayColor : day.isCurrentMonth ? 'fg.default' : outsideColor;
          const dayLabel = `${day.date.getMonth() + 1}月${day.date.getDate()}日`;
          const activateDay = () => {
            if (!isActivatable) {
              return;
            }
            onDayActivate(dayEvents, day.key);
          };
          const dayCell = (
            <Center key={day.key}
                    h={fillHeight ? '100%' : '9'}
                    position={'relative'}
                    overflow={'hidden'}
                    borderRadius={'md'}
                    border={isToday || isSelected ? '2px solid' : '1px solid'}
                    borderColor={isSelected ? 'bg.inverted' : isToday ? 'impact.500' : isPlain ? 'transparent' : 'border.subtle'}
                    bg={bg}
                    color={color}
                    fontSize={isToday ? 'md' : 'sm'}
                    fontWeight={isToday || hasEvent ? 'bold' : 'normal'}
                    tabIndex={hasEvent ? 0 : undefined}
                    cursor={isActivatable ? 'pointer' : 'default'}
                    role={isActivatable ? 'button' : undefined}
                    aria-pressed={isSelectable && isActivatable ? isSelected : undefined}
                    onClick={isActivatable ? activateDay : undefined}
                    onKeyDown={isActivatable ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        activateDay();
                      }
                    } : undefined}
                    aria-label={`${dayLabel}${isToday ? ' 今日' : ''}${hasEvent ? ' イベントあり' : ''}${hasMarked ? ' 星を付けたイベントあり' : ''}`}
                    >
              {day.date.getDate()}
              {hasMarked && (
                <Box as={'span'}
                     aria-hidden
                     position={'absolute'}
                     top={0}
                     right={0}
                     borderTop={'13px solid'}
                     borderTopColor={'bg.markRibbon'}
                     borderLeft={'13px solid transparent'}
                     />
              )}
            </Center>
          );

          if (!hasEvent) {
            return dayCell;
          }

          return (
            <Tooltip key={day.key}
                     label={<EventDayTooltip events={dayEvents} isMarked={isMarked} />}
                     hasArrow
                     maxW={{base: '240px', md: '280px'}}
                     placement='top'
                     openDelay={200}
                     isDisabled={suppressTooltips}
                     >
              {dayCell}
            </Tooltip>
          );
        })}
      </Grid>
      {isLoading ? (
        <Text fontSize={'xs'} color={'fg.subtle'}>イベント日を読み込み中です</Text>
      ) : errorMessage ? (
        <Text fontSize={'xs'} color={'fg.impact'}>イベント日を取得できませんでした</Text>
      ) : null}
    </Stack>
  );
}

function EventDayTooltip<T extends MiniEventCalendarEvent>({ events, isMarked }: { events: T[]; isMarked: (event: T) => boolean }) {
  return (
    <Stack spacing={'1'}>
      {events.map((event) => (
        <Text key={event.uid}
              fontSize={'xs'}
              lineHeight={'1.4'}
              >
          <Text as={'span'} fontWeight={'bold'}>
            {formatEventTime(event.started_at)}
          </Text>{' '}
          {event.title}
          {isMarked(event) && (
            <Box as={StarFill} display={'inline-block'} ml={'1'} verticalAlign={'-0.1em'} color={'yellow.300'} _dark={{ color: 'yellow.700' }} aria-label={'星'} role={'img'} />
          )}
        </Text>
      ))}
    </Stack>
  );
}

function formatEventTime(startedAt: string): string {
  const startedAtDate = new Date(startedAt);
  const hours = startedAtDate.getHours();
  const minutes = `${startedAtDate.getMinutes()}`.padStart(2, '0');

  return `${hours}:${minutes}-`;
}
