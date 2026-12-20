import { formatEventDateKey } from './eventAnchors';
import { isFutureEvent } from './eventGroups';
import type { ApiEvent } from '../types/events';

// 1日あたりの件数を何段階の濃さで塗るか。3件以上は同じ濃さにする。
export const YEAR_ACTIVITY_MAX_LEVEL = 3;

export type YearActivityDay<T extends ApiEvent = ApiEvent> = {
  dateKey: string; // YYYY-MM-DD
  events: T[];
  level: number; // 0(開催なし)〜YEAR_ACTIVITY_MAX_LEVEL
  isUpcoming: boolean; // まだ終わっていないイベントを含む
  isToday: boolean;
  isFuture: boolean; // 今日より後の日
  // 絞り込みで一覧から外れたイベントだけがある日(level は 0)
  hasHiddenEvents: boolean;
};

// 1月1日が日曜以外のとき、最初の週の空きを埋めるマス
export type YearActivityPadding = { dateKey: null };

export type YearActivityCell<T extends ApiEvent = ApiEvent> = YearActivityDay<T> | YearActivityPadding;

export function isYearActivityDay<T extends ApiEvent>(cell: YearActivityCell<T>): cell is YearActivityDay<T> {
  return cell.dateKey !== null;
}

// GitHub の草のように、日曜始まりの週を1列として1年分のマスを並べる。
// 縦7段 × 横の週数で並べる前提で、週の途中から始まる1月1日の前は
// 空きのマスで埋める。別の年のイベントと日付が読めないものは数えない。
// 絞り込み中は allEvents に絞り込む前のイベントを渡すと、絞り込みで
// 外れたイベントしかない日に hasHiddenEvents が付く。
export function buildYearActivityCells<T extends ApiEvent>(
  events: T[],
  year: number,
  now: Date,
  allEvents: ApiEvent[] = [],
): YearActivityCell<T>[] {
  const todayKey = formatEventDateKey(now);
  const eventsByDate = groupByDate(events, year);
  const allEventsByDate = groupByDate(allEvents, year);

  const firstDay = new Date(year, 0, 1);
  const cells: YearActivityCell<T>[] = Array.from({ length: firstDay.getDay() }, () => ({ dateKey: null }));

  for (const date = firstDay; date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
    const dateKey = formatEventDateKey(date);
    const dayEvents = eventsByDate.get(dateKey) ?? [];
    cells.push({
      dateKey,
      events: dayEvents,
      level: Math.min(dayEvents.length, YEAR_ACTIVITY_MAX_LEVEL),
      isUpcoming: dayEvents.some((event) => isFutureEvent(event, now)),
      isToday: dateKey === todayKey,
      isFuture: dateKey > todayKey,
      hasHiddenEvents: dayEvents.length === 0 && allEventsByDate.has(dateKey),
    });
  }

  return cells;
}

function groupByDate<T extends ApiEvent>(events: T[], year: number): Map<string, T[]> {
  const eventsByDate = new Map<string, T[]>();
  for (const event of events) {
    const start = new Date(event.started_at);
    if (Number.isNaN(start.getTime()) || start.getFullYear() !== year) {
      continue;
    }
    const dateKey = formatEventDateKey(start);
    const dayEvents = eventsByDate.get(dateKey);
    if (dayEvents) {
      dayEvents.push(event);
    } else {
      eventsByDate.set(dateKey, [event]);
    }
  }
  return eventsByDate;
}

// 横スクロールの初期位置。今日のマスの右端(スクロールの中での位置)の
// さらに trailing だけ右までが、表示幅の右端に収まるようにする。
// 収まるなら 0(左端のまま)。右側の上限はブラウザが丸める。
export function getTodayScrollLeft(todayRight: number, viewportWidth: number, trailing: number): number {
  return Math.max(0, todayRight + trailing - viewportWidth);
}

const WEEK_DAYS = ['日', '月', '火', '水', '木', '金', '土'];

// 例: 「12月27日(日) 2件・開催予定」
export function formatYearActivityDayLabel(day: Pick<YearActivityDay, 'dateKey' | 'events' | 'isUpcoming'>): string {
  const [year, month, date] = day.dateKey.split('-').map(Number);
  const weekDay = WEEK_DAYS[new Date(year, month - 1, date).getDay()];
  const upcoming = day.isUpcoming ? '・開催予定' : '';
  return `${month}月${date}日(${weekDay}) ${day.events.length}件${upcoming}`;
}
