import { formatEventDateKey } from './eventAnchors';
import { isEventNew, type NewEventTrackingData } from './newEventTracking';

export type GroupBadgeType = 'ongoing' | 'today' | 'new';

type GroupBadgeEvent = {
  uid: string;
  started_at: string;
  ended_at: string;
  updated_at: string;
};

// コミュニティが持つイベントの中に「開催中」「本日開催」「新着あり」に
// 該当するものがあるかどうかを判定する。優先順位は ongoing > today > new。
export function getGroupBadge(
  events: GroupBadgeEvent[],
  now: Date,
  trackingData: NewEventTrackingData,
): GroupBadgeType | null {
  let type: GroupBadgeType | null = null;
  let hasNew = false;
  const todayKey = formatEventDateKey(now);

  for (const event of events) {
    const start = new Date(event.started_at);
    const end = new Date(event.ended_at);

    if (isEventNew(trackingData, event, now)) {
      hasNew = true;
    }

    const hasEnded = now.getTime() > end.getTime();
    if (hasEnded) {
      continue;
    }

    const isOngoing = now.getTime() >= start.getTime();
    const isToday = formatEventDateKey(start) === todayKey;
    if (!isOngoing && !isToday) {
      continue;
    }

    if (isOngoing) {
      type = 'ongoing';
    } else if (type !== 'ongoing') {
      type = 'today';
    }
  }

  if (type) {
    return type;
  }
  if (hasNew) {
    return 'new';
  }
  return null;
}

