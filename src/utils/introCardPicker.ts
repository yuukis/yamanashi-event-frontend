import { isVisibleEvent } from './eventGroups';
import { sortByStartedAtDesc } from './eventSort';
import { searchEvents, searchGroups } from './siteSearch';
import type { SearchTerm } from './searchText';
import type { ApiEvent, ApiGroup } from '../types/events';

// 自己紹介カードの「会を足す」「コミュニティを選ぶ」シートの並びと絞り込み(Issue #224)。

// シートに並べる会: 中止でなく、開催が始まっているもの。新しい順
export function getPickableEvents<T extends ApiEvent>(events: T[], now: Date): T[] {
  return events
    .filter((event) => isVisibleEvent(event) && new Date(event.started_at).getTime() <= now.getTime())
    .sort(sortByStartedAtDesc);
}

export type EventPickerFilter = {
  isMarkedOnly: boolean;
  year: number | null;
  groupKey: string | null;
  terms: SearchTerm[];
};

export function getEventYear(event: ApiEvent): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', year: 'numeric' }).format(new Date(event.started_at)));
}

// ピル(★・年・コミュニティ)と検索は重ねて使える
export function filterPickerEvents<T extends ApiEvent>(events: T[], filter: EventPickerFilter, markedUids: ReadonlySet<string>): T[] {
  const filtered = events.filter((event) => (
    (!filter.isMarkedOnly || markedUids.has(event.uid))
    && (filter.year === null || getEventYear(event) === filter.year)
    && (filter.groupKey === null || event.group_key === filter.groupKey)
  ));
  return filter.terms.length === 0 ? filtered : searchEvents(filtered, filter.terms);
}

// 年のピル: 会のある年を新しい順に
export function getPickerYears(events: ApiEvent[]): number[] {
  return [...new Set(events.map(getEventYear))].sort((a, b) => b - a);
}

// コミュニティのピル: すべて並べると多すぎるので、カードに入れたコミュニティと、
// ★を付けた会のあるコミュニティ(多い順)だけにする。ほかは検索で探す
export function getPickerGroupKeys(events: ApiEvent[], markedUids: ReadonlySet<string>, cardGroupKeys: string[]): string[] {
  const counts = countMarkedByGroup(events, markedUids);
  const marked = [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
  return [...new Set([...cardGroupKeys, ...marked])];
}

function countMarkedByGroup(events: ApiEvent[], markedUids: ReadonlySet<string>): Map<string, number> {
  const counts = new Map<string, number>();
  events.forEach((event) => {
    if (event.group_key && markedUids.has(event.uid)) {
      counts.set(event.group_key, (counts.get(event.group_key) ?? 0) + 1);
    }
  });
  return counts;
}

export type PickableGroup<G extends ApiGroup> = { group: G; markedCount: number };

// コミュニティのシート: すべてのコミュニティ(参加していなくても選べる)。
// ★を付けた会が多い順、そのあとは最近開催した順
export function rankPickerGroups<G extends ApiGroup>(groups: G[], pickableEvents: ApiEvent[], markedUids: ReadonlySet<string>, terms: SearchTerm[]): PickableGroup<G>[] {
  const counts = countMarkedByGroup(pickableEvents, markedUids);
  const lastStarted = new Map<string, number>();
  pickableEvents.forEach((event) => {
    if (event.group_key && !lastStarted.has(event.group_key)) {
      // pickableEvents は新しい順なので、最初に出てきたものがいちばん新しい
      lastStarted.set(event.group_key, new Date(event.started_at).getTime());
    }
  });
  const matched = terms.length === 0 ? groups : searchGroups(groups, terms) as G[];
  return matched
    .map((group) => ({ group, markedCount: counts.get(group.key) ?? 0 }))
    .sort((a, b) => (b.markedCount - a.markedCount)
      || ((lastStarted.get(b.group.key) ?? 0) - (lastStarted.get(a.group.key) ?? 0)));
}
