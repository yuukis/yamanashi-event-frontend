import { formatEventDateKey, getEventDateAnchorId } from './eventAnchors';
import type { EventListItem } from '../components/EventListView';
import type { EventWithGroup } from '../types/events';

// 各開催日の最初のイベントに日付アンカー(date-YYYYMMDD)を付ける。
// カレンダーや月別インデックスからのジャンプ先になる。同じページに
// 複数の一覧があるときは anchoredDateKeys を共有し、同じ日付の
// アンカーを2つ作らない。
export function buildDateAnchoredItems(
  events: EventWithGroup[],
  anchoredDateKeys: Set<string> = new Set(),
): EventListItem[] {
  return events.map((event, index) => {
    const eventDateKey = formatEventDateKey(new Date(event.started_at));
    const previousEvent = events[index - 1];
    const previousEventDateKey = previousEvent
      ? formatEventDateKey(new Date(previousEvent.started_at))
      : null;
    const shouldAttachAnchor = eventDateKey !== previousEventDateKey
      && !anchoredDateKeys.has(eventDateKey);

    if (!shouldAttachAnchor) {
      return { event };
    }
    anchoredDateKeys.add(eventDateKey);
    return { event, anchorId: getEventDateAnchorId(eventDateKey) };
  });
}
