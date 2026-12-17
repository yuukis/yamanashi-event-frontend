import { formatEventDateKey } from './eventAnchors';

export type MonthIndexEntry = {
  month: number; // 1〜12
  count: number;
  // その月で最初に開催されるイベントの日付キー(YYYY-MM-DD)。0件なら null。
  firstDateKey: string | null;
};

// 指定年のイベントを開催月ごとに数える。別の年のイベントは数えない。
export function buildMonthIndex(events: { started_at: string }[], year: number): MonthIndexEntry[] {
  const entries: MonthIndexEntry[] = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    count: 0,
    firstDateKey: null,
  }));

  for (const event of events) {
    const start = new Date(event.started_at);
    if (Number.isNaN(start.getTime()) || start.getFullYear() !== year) {
      continue;
    }
    const entry = entries[start.getMonth()];
    const dateKey = formatEventDateKey(start);
    entry.count += 1;
    if (entry.firstDateKey === null || dateKey < entry.firstDateKey) {
      entry.firstDateKey = dateKey;
    }
  }

  return entries;
}
