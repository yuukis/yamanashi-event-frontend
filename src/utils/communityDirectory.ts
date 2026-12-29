import type { ApiEvent, ApiGroup } from '../types/events';

// 「最近活動している」とみなす期間。「今年」で区切ると1月にはほぼ
// 空になるため、直近12か月で見る。
export const ACTIVITY_WINDOW_MONTHS = 12;
// 活動のマス目で、今月より先に表示する月数(開催予定を見せる)。
export const ACTIVITY_FUTURE_MONTHS = 3;
// 棚に並べるイベントの数。
export const SHELF_EVENT_COUNT = 3;
// この月数以上でイベントがあれば「ほぼ毎月開催」とする。
const MONTHLY_THRESHOLD = 10;
// テーマとして出すキーワードの数の上限。
const MAX_THEMES = 8;
// これ以上の割合のコミュニティに付いているキーワードは、絞り込みに
// ならないのでテーマにしない(例: 「初心者歓迎」)。
const THEME_MAX_COVERAGE = 0.75;

export type ActivityMonth = {
  year: number;
  month: number; // 1〜12
  // 開催済みの回数。
  count: number;
  // これから開催される予定の回数(今月と先の月)。
  upcomingCount: number;
  isFuture: boolean;
};

export type CommunityShelf = {
  group: ApiGroup;
  // 棚に並べるイベント。次回の開催予定を先頭に、残りは新しい順。
  // コミュニティ一覧では直近12か月のもの、イベントのページでは期間を区切らない。
  shelfEvents: ApiEvent[];
  nextEvent: ApiEvent | null;
  lastEvent: ApiEvent | null;
  // 直近12か月(未来の予定は含めない)の開催回数。
  recentEventCount: number;
  // 古い月から順に、直近12か月(今月まで)と、その先の ACTIVITY_FUTURE_MONTHS か月分。
  activityMonths: ActivityMonth[];
  isMonthly: boolean;
  keywords: Set<string>;
};

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

// 今月を含む直近12か月の、各月の初日。
function recentMonthStarts(now: Date): Date[] {
  const thisMonth = startOfMonth(now);
  return Array.from({ length: ACTIVITY_WINDOW_MONTHS }, (_, index) => (
    addMonths(thisMonth, index - (ACTIVITY_WINDOW_MONTHS - 1))
  ));
}

// 草で数える期間の始まり(12か月前の月の初日)。
export function activityWindowStart(now: Date): Date {
  return recentMonthStarts(now)[0];
}

function eventTime(event: Pick<ApiEvent, 'started_at'>): number {
  return new Date(event.started_at).getTime();
}

// 同じイベントが複数の取得元(年別・今後の予定)に含まれるため uid で重複を除く。
export function mergeEvents(...lists: ApiEvent[][]): ApiEvent[] {
  const byUid = new Map<string, ApiEvent>();
  for (const list of lists) {
    for (const event of list) {
      byUid.set(event.uid, event);
    }
  }
  return [...byUid.values()];
}

// 1つのコミュニティの棚。shelfEvents の候補(shelfCandidates)と、草や回数を数えるイベント(groupEvents)は分けて受け取る。
function buildShelf(group: ApiGroup, groupEvents: ApiEvent[], shelfCandidates: ApiEvent[], now: Date): CommunityShelf {
  const monthStarts = recentMonthStarts(now);
  const windowStart = monthStarts[0].getTime();
  const nowTime = now.getTime();

  const upcoming = groupEvents
    .filter((event) => eventTime(event) >= nowTime)
    .sort((a, b) => eventTime(a) - eventTime(b));
  const past = groupEvents
    .filter((event) => eventTime(event) < nowTime)
    .sort((a, b) => eventTime(b) - eventTime(a));
  const nextEvent = upcoming[0] ?? null;
  const recentPast = past.filter((event) => eventTime(event) >= windowStart);

  const futureMonthStarts = Array.from({ length: ACTIVITY_FUTURE_MONTHS }, (_, index) => (
    addMonths(monthStarts[monthStarts.length - 1], index + 1)
  ));
  const activityMonths: ActivityMonth[] = [...monthStarts, ...futureMonthStarts].map((monthStart, index) => ({
    year: monthStart.getFullYear(),
    month: monthStart.getMonth() + 1,
    count: 0,
    upcomingCount: 0,
    isFuture: index >= monthStarts.length,
  }));
  const monthIndexOf = (event: ApiEvent) => {
    const start = new Date(event.started_at);
    return (start.getFullYear() - monthStarts[0].getFullYear()) * 12
      + start.getMonth() - monthStarts[0].getMonth();
  };
  for (const event of recentPast) {
    const index = monthIndexOf(event);
    if (index >= 0 && index < activityMonths.length) {
      activityMonths[index].count += 1;
    }
  }
  for (const event of upcoming) {
    const index = monthIndexOf(event);
    if (index >= 0 && index < activityMonths.length) {
      activityMonths[index].upcomingCount += 1;
    }
  }

  const keywords = new Set<string>();
  groupEvents.forEach((event) => (event.keywords ?? []).forEach((keyword) => keywords.add(keyword)));

  const candidateUids = new Set(shelfCandidates.map((event) => event.uid));
  const candidateUpcoming = upcoming.filter((event) => candidateUids.has(event.uid));
  const candidatePast = past.filter((event) => candidateUids.has(event.uid));

  return {
    group,
    shelfEvents: [...candidateUpcoming.slice(0, 1), ...candidatePast].slice(0, SHELF_EVENT_COUNT),
    nextEvent,
    lastEvent: past[0] ?? null,
    recentEventCount: recentPast.length,
    activityMonths,
    isMonthly: activityMonths.filter((month) => !month.isFuture && month.count > 0).length >= MONTHLY_THRESHOLD,
    keywords,
  };
}

// イベントのページに出す、主催コミュニティの棚。直近12か月に限らず、次回の予定を先頭に
// 最後に開催したものから並べ、表示中のイベント(excludeUid)は外す。草や回数は表示中のイベントも数える。
export function buildEventPageShelf(group: ApiGroup, events: ApiEvent[], now: Date, excludeUid: string): CommunityShelf {
  const groupEvents = events.filter((event) => !Number.isNaN(eventTime(event)));
  return buildShelf(group, groupEvents, groupEvents.filter((event) => event.uid !== excludeUid), now);
}

export function buildCommunityShelves(groups: ApiGroup[], events: ApiEvent[], now: Date): CommunityShelf[] {
  const windowStart = recentMonthStarts(now)[0].getTime();

  const eventsByGroup = new Map<string, ApiEvent[]>();
  for (const event of events) {
    const time = eventTime(event);
    if (!event.group_key || Number.isNaN(time) || time < windowStart) {
      continue;
    }
    const list = eventsByGroup.get(event.group_key) ?? [];
    list.push(event);
    eventsByGroup.set(event.group_key, list);
  }

  const shelves: CommunityShelf[] = [];
  for (const group of groups) {
    const groupEvents = eventsByGroup.get(group.key);
    if (!groupEvents || groupEvents.length === 0) {
      continue;
    }
    shelves.push(buildShelf(group, groupEvents, groupEvents, now));
  }

  // 次の開催が近い順、予定がなければ最後の開催が新しい順に並べる。
  return shelves.sort((a, b) => {
    if (a.nextEvent && b.nextEvent) {
      return eventTime(a.nextEvent) - eventTime(b.nextEvent);
    }
    if (a.nextEvent || b.nextEvent) {
      return a.nextEvent ? -1 : 1;
    }
    const aLast = a.lastEvent ? eventTime(a.lastEvent) : 0;
    const bLast = b.lastEvent ? eventTime(b.lastEvent) : 0;
    return bLast - aLast || a.group.title.localeCompare(b.group.title, 'ja');
  });
}

// キーワードごとに、付いているコミュニティの数と、テーマにできる上限の数。
function countKeywordGroups(shelves: CommunityShelf[]): { groupCounts: Map<string, number>; maxCount: number } {
  const groupCounts = new Map<string, number>();
  for (const shelf of shelves) {
    shelf.keywords.forEach((keyword) => groupCounts.set(keyword, (groupCounts.get(keyword) ?? 0) + 1));
  }
  return { groupCounts, maxCount: Math.max(1, Math.floor(shelves.length * THEME_MAX_COVERAGE)) };
}

// 大半のコミュニティに付いていて、テーマにしないキーワード(例: 「初心者歓迎」)。
// コミュニティの OGP 画像(shared/groupOgp.ts)でも、そのコミュニティらしさを表さない語として除く。
export function buildCommonKeywords(shelves: CommunityShelf[]): Set<string> {
  const { groupCounts, maxCount } = countKeywordGroups(shelves);
  return new Set([...groupCounts.entries()].filter(([, count]) => count > maxCount).map(([keyword]) => keyword));
}

// 複数のコミュニティに共通し、かつ大半には付いていないキーワードを
// テーマとして返す。付いているコミュニティが多い順。
export function buildThemes(shelves: CommunityShelf[]): string[] {
  const { groupCounts, maxCount } = countKeywordGroups(shelves);
  return [...groupCounts.entries()]
    .filter(([, count]) => count >= 2 && count <= maxCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .slice(0, MAX_THEMES)
    .map(([keyword]) => keyword);
}

// 直近12か月に開催のなかったコミュニティ。名前順。
export function buildOtherCommunities(groups: ApiGroup[], activeKeys: Set<string>): ApiGroup[] {
  return groups
    .filter((group) => !activeKeys.has(group.key))
    .sort((a, b) => a.title.localeCompare(b.title, 'ja'));
}

export function matchesCommunityQuery(group: ApiGroup, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return true;
  }
  return `${group.title} ${group.sub_title ?? ''}`.toLowerCase().includes(trimmed);
}
