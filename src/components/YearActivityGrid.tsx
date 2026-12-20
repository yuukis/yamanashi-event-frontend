import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { Box, Skeleton, Stack, Text, Tooltip } from '@chakra-ui/react';
import { buildYearActivityCells, formatYearActivityDayLabel, getTodayScrollLeft, isYearActivityDay, type YearActivityDay } from '../utils/yearActivity';
import { getNow, subscribeNow } from '../utils/nowTicker';
import { formatEventDateKey } from '../utils/eventAnchors';
import type { ApiEvent } from '../types/events';

const CELL_SIZE = '11px';
const CELL_GAP = '2px';
// 7段 × 11px + 6 × 2px
const GRID_HEIGHT = '89px';
const TODAY_RING = 'inset 0 0 0 1.5px var(--chakra-colors-fg-default)';
const HOVER_RING = '0 0 0 1.5px var(--chakra-colors-fg-default)';
const EMPTY_RING = 'inset 0 0 0 1px var(--chakra-colors-blackAlpha-50)';
// 横スクロールの箱は縦方向もはみ出しを切るため、端の段や列のマスに付く
// ホバーの枠(1.5px)とフォーカスの枠(offset 1px + 2px)が切れないよう、
// 箱の内側に余白を取り、その分だけカードの余白を減らす
const RING_SPACE = '3px';
const CARD_PADDING = `calc(var(--chakra-space-3) - ${RING_SPACE})`;
// 横スクロールの初期位置で、今日の列より右に見せておく幅(約2週分)
const TODAY_TRAILING_SPACE_PX = 26;

type YearActivityGridProps<T extends ApiEvent> = {
  year: number;
  events: T[];
  // 絞り込み中だけ、絞り込む前のイベントを渡す。外れたイベントしかない日をグレーで残す
  allEvents?: ApiEvent[];
  isLoading: boolean;
  onDayActivate: (dateKey: string) => void;
};

function getDayColor(day: YearActivityDay): string {
  if (day.level === 0) {
    return day.hasHiddenEvents ? 'activity.dayHidden' : 'activity.dayEmpty';
  }
  return `activity.${day.isUpcoming ? 'dayUpcoming' : 'dayPast'}${day.level}`;
}

// 年別ページの先頭に置く、GitHub の草のような1年分の開催状況。
// 開催日のマスにカーソルを合わせるとその日のイベントを出し、押すと
// 一覧のその日へ移動する。絞り込みで外れた日のグレーのマスには何も出さない。キーボードでは開催日のマスだけを矢印キーで
// 渡り歩けるようにし、Tab で止まるのは1マスだけにする。
export function YearActivityGrid<T extends ApiEvent>({ year, events, allEvents, isLoading, onDayActivate }: YearActivityGridProps<T>) {
  const now = useSyncExternalStore(subscribeNow, getNow);
  const todayKey = formatEventDateKey(now);
  const cells = useMemo(
    () => buildYearActivityCells(events, year, now, allEvents),
    [events, year, now, allEvents],
  );
  const eventDays = useMemo(
    () => cells.filter((cell): cell is YearActivityDay<T> => isYearActivityDay(cell) && cell.level > 0),
    [cells],
  );
  const [focusedDateKey, setFocusedDateKey] = useState<string | null>(null);
  // Tab で止まるマス。最後に触れたマスがなければ、今日までで最後の開催日にする
  const pastEventDays = eventDays.filter((day) => !day.isFuture);
  const tabStopDateKey = eventDays.some((day) => day.dateKey === focusedDateKey)
    ? focusedDateKey
    : (pastEventDays[pastEventDays.length - 1] ?? eventDays[0])?.dateKey ?? null;

  const scrollRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  const isCurrentYear = todayKey.startsWith(`${year}-`);

  // 幅が足りず横スクロールになるときは、今年なら今日の列を右端の少し手前に
  // 置き、今日までの実績が見えるようにする。ほかの年は1月から見せる
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || isLoading) {
      return;
    }
    const todayCell = isCurrentYear
      ? el.querySelector<HTMLElement>(`[data-activity-day="${todayKey}"]`)
      : null;
    if (!todayCell) {
      el.scrollLeft = 0;
      return;
    }
    const todayRight = todayCell.getBoundingClientRect().right - el.getBoundingClientRect().left + el.scrollLeft;
    el.scrollLeft = getTodayScrollLeft(todayRight, el.clientWidth, TODAY_TRAILING_SPACE_PX);
  }, [isCurrentYear, isLoading, todayKey, year]);

  const moveFocus = (e: KeyboardEvent, index: number) => {
    const nextIndex = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: eventDays.length - 1,
    }[e.key];
    if (nextIndex === undefined) {
      return;
    }
    e.preventDefault();
    const next = eventDays[Math.max(0, Math.min(nextIndex, eventDays.length - 1))];
    setFocusedDateKey(next.dateKey);
    cellRefs.current.get(next.dateKey)?.focus();
  };

  if (isLoading) {
    return <Skeleton h={`calc(${GRID_HEIGHT} + 1.5rem + 2px)`} borderRadius={'lg'} />;
  }

  return (
    <Box bg={'bg.surface'}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={'lg'}
         p={CARD_PADDING}
         >
      <Box ref={scrollRef}
           overflowX={'auto'}
           p={RING_SPACE}
           sx={{ scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}
           >
        <Box role={'group'}
             aria-label={`${year}年の日別の開催数`}
             display={'grid'}
             gridTemplateRows={`repeat(7, ${CELL_SIZE})`}
             gridAutoColumns={CELL_SIZE}
             gridAutoFlow={'column'}
             gap={CELL_GAP}
             h={GRID_HEIGHT}
             >
          {cells.map((cell, cellIndex) => {
            if (!isYearActivityDay(cell)) {
              return <Box key={`pad-${cellIndex}`} aria-hidden={'true'} />;
            }
            if (cell.level === 0) {
              return (
                <Box key={cell.dateKey}
                     aria-hidden={'true'}
                     borderRadius={'2px'}
                     bg={getDayColor(cell)}
                     boxShadow={cell.isToday ? TODAY_RING : EMPTY_RING}
                     opacity={cell.isFuture ? 0.45 : 1}
                     data-activity-day={cell.dateKey}
                     data-hidden-events={cell.hasHiddenEvents || undefined}
                     />
              );
            }
            const index = eventDays.indexOf(cell);
            const label = formatYearActivityDayLabel(cell);
            return (
              <Tooltip key={cell.dateKey}
                       label={<YearActivityDayTooltip label={label} events={cell.events} />}
                       hasArrow
                       placement={'top'}
                       maxW={'300px'}
                       openDelay={100}
                       >
                <Box as={'button'}
                     type={'button'}
                     ref={(el: HTMLButtonElement | null) => {
                       if (el) {
                         cellRefs.current.set(cell.dateKey, el);
                       } else {
                         cellRefs.current.delete(cell.dateKey);
                       }
                     }}
                     tabIndex={cell.dateKey === tabStopDateKey ? 0 : -1}
                     aria-label={`${label}。一覧のこの日へ移動`}
                     borderRadius={'2px'}
                     bg={getDayColor(cell)}
                     boxShadow={cell.isToday ? TODAY_RING : 'none'}
                     _hover={{ boxShadow: HOVER_RING }}
                     _focusVisible={{ outline: '2px solid', outlineColor: 'blue.500', outlineOffset: '1px' }}
                     onFocus={() => setFocusedDateKey(cell.dateKey)}
                     onKeyDown={(e: KeyboardEvent) => moveFocus(e, index)}
                     onClick={() => onDayActivate(cell.dateKey)}
                     data-activity-day={cell.dateKey}
                     data-level={cell.level}
                     />
              </Tooltip>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
}

function YearActivityDayTooltip({ label, events }: { label: string; events: ApiEvent[] }) {
  return (
    <Stack spacing={'0.5'}>
      <Text fontSize={'xs'} fontWeight={'bold'}>{label}</Text>
      {events.map((event) => (
        <Text key={event.uid} fontSize={'xs'} lineHeight={'1.4'} noOfLines={1}>
          {event.title}
        </Text>
      ))}
    </Stack>
  );
}
