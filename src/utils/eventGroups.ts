import type { ApiEvent, ApiGroup, EventWithGroup } from '../types/events';

export function enrichEventsWithGroups(
  events: ApiEvent[],
  groups: ApiGroup[],
): EventWithGroup[] {
  const groupByKey = Object.fromEntries(
    groups.map((group) => [group.key, group]),
  );

  return events.map((event) => {
    const group = event.group_key ? groupByKey[event.group_key] : undefined;
    if (!group) {
      return { ...event, is_registered_group: false };
    }

    return {
      ...event,
      group_image_url: group.image_url,
      archive_source: group.archive_source,
      archive_url: group.archive_url,
      is_registered_group: true,
    };
  });
}

export function isVisibleEvent(event: ApiEvent) {
  return event.open_status !== 'cancelled';
}

// open_status は API 側の同期やキャッシュの都合で、終了後もしばらく
// close にならない。終了時刻を過ぎていれば close を待たずに終了とみなす。
export function isPastEvent(event: ApiEvent, now: Date) {
  return event.open_status === 'close'
    || (isVisibleEvent(event) && now.getTime() > new Date(event.ended_at).getTime());
}

export function isFutureEvent(event: ApiEvent, now: Date) {
  return isVisibleEvent(event) && !isPastEvent(event, now);
}

export function isArchiveEvent(event: ApiEvent) {
  return event.source === 'archive';
}

export type GroupEventDates = {
  uid: string;
  started_at: string;
  ended_at: string;
  updated_at: string;
};

export function countGroups(
  events: EventWithGroup[],
  groups: ApiGroup[],
): { key: string; name: string; imageUrl?: string | null; count: number; events: GroupEventDates[] }[] {
  const groupByKey = new Map(groups.map((group) => [group.key, group]));
  const counts = new Map<string, { name: string; imageUrl?: string | null; count: number; events: GroupEventDates[] }>();
  for (const event of events) {
    const group = event.group_key ? groupByKey.get(event.group_key) : undefined;
    // event.group_name が欠けているデータでも、group_key が /groups に
    // 存在するなら title をフォールバック名として扱い、集計対象から
    // 漏らさないようにする。
    const name = event.group_name || group?.title;
    if (!event.group_key || !group || !name) {
      continue;
    }
    const entry = counts.get(event.group_key);
    const eventDates = { uid: event.uid, started_at: event.started_at, ended_at: event.ended_at, updated_at: event.updated_at };
    if (entry) {
      entry.count += 1;
      entry.events.push(eventDates);
    } else {
      counts.set(event.group_key, { name, imageUrl: group.image_url, count: 1, events: [eventDates] });
    }
  }
  return [...counts.entries()]
    .map(([key, { name, imageUrl, count, events: groupEvents }]) => ({ key, name, imageUrl, count, events: groupEvents }))
    .sort((a, b) => b.count - a.count);
}

export function filterEventsByGroup<T extends ApiEvent>(
  events: T[],
  groupKey: string | null,
): T[] {
  if (!groupKey) {
    return events;
  }
  return events.filter((event) => event.group_key === groupKey);
}
