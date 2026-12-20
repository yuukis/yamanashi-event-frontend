import { useMemo, useSyncExternalStore } from 'react';
import { isFutureEvent, isPastEvent } from './eventGroups';
import { sortByStartedAtAsc, sortByStartedAtDesc } from './eventSort';
import { getNow, subscribeNow } from './nowTicker';
import type { ApiEvent } from '../types/events';

// イベントを「これから・開催中」(近い順)と「終了済み」(新しい順)に分ける。
// 取得時に一度だけ分けると、ページを開いたまま終了時刻を過ぎたイベントが
// 開催予定に残るため、現在時刻の更新(1分ごと)に合わせて分け直す。
export function useEventsByTiming<T extends ApiEvent>(events: T[]): { futureEvents: T[]; pastEvents: T[] } {
  const now = useSyncExternalStore(subscribeNow, getNow);
  return useMemo(() => ({
    futureEvents: events.filter((event) => isFutureEvent(event, now)).sort(sortByStartedAtAsc),
    pastEvents: events.filter((event) => isPastEvent(event, now)).sort(sortByStartedAtDesc),
  }), [events, now]);
}
