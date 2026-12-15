import type { ApiEvent } from '../types/events';
import { SITE_URL } from './site';

export const RECAP_UIDS_PARAM = 'e';
export const MAX_RECAP_EVENTS = 200;

const CONNPASS_UID_PATTERN = /^event_(\d+)@connpass\.com$/;
const COMPACT_CONNPASS_TOKEN_PATTERN = /^\d+$/;

export function encodeRecapUid(uid: string): string {
  const match = CONNPASS_UID_PATTERN.exec(uid);
  return match ? match[1] : uid;
}

export function decodeRecapUid(token: string): string {
  return COMPACT_CONNPASS_TOKEN_PATTERN.test(token) ? `event_${token}@connpass.com` : token;
}

export function encodeRecapUids(uids: string[]): string {
  return uids.map((uid) => encodeURIComponent(encodeRecapUid(uid))).join(',');
}

export function decodeRecapUids(param: string | null): string[] {
  if (!param) {
    return [];
  }
  const uids = param
    .split(',')
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
    .map(decodeRecapUid);
  return [...new Set(uids)].slice(0, MAX_RECAP_EVENTS);
}

export function buildRecapPath(year: number): string {
  return `/recap/${year}`;
}

export function buildRecapShareUrl(year: number, uids: string[]): string {
  return `${SITE_URL}${buildRecapPath(year)}?${RECAP_UIDS_PARAM}=${encodeRecapUids(uids)}`;
}

export function getRecapSeasonYear(now: Date): number | null {
  const month = now.getMonth() + 1;
  if (month === 12) {
    return now.getFullYear();
  }
  if (month === 1) {
    return now.getFullYear() - 1;
  }
  return null;
}

export function isRecapTargetEvent(event: ApiEvent, now: Date): boolean {
  return event.open_status !== 'cancelled' && new Date(event.started_at).getTime() <= now.getTime();
}

export type RecapGroupStat = {
  key: string;
  name: string;
  imageUrl: string | null;
  count: number;
};

export type RecapStats = {
  eventCount: number;
  groups: RecapGroupStat[];
  monthCounts: number[];
  busiestMonth: number | null;
  topKeywords: string[];
};

const TOP_KEYWORDS_LIMIT = 6;

type RecapEventInput = Pick<ApiEvent, 'uid' | 'started_at' | 'group_key' | 'group_name'> & {
  keywords?: string[] | null;
  group_image_url?: string | null;
};

export function buildRecapStats(events: RecapEventInput[]): RecapStats {
  const monthCounts = Array.from({ length: 12 }, () => 0);
  const groupsByKey = new Map<string, RecapGroupStat>();
  const keywordCounts = new Map<string, number>();

  for (const event of events) {
    for (const keyword of event.keywords ?? []) {
      keywordCounts.set(keyword, (keywordCounts.get(keyword) ?? 0) + 1);
    }

    const month = new Date(event.started_at).getMonth();
    monthCounts[month] += 1;

    const key = event.group_key ?? event.group_name;
    if (!key) {
      continue;
    }
    const existing = groupsByKey.get(key);
    if (existing) {
      existing.count += 1;
      existing.imageUrl ??= event.group_image_url ?? null;
    } else {
      groupsByKey.set(key, {
        key,
        name: event.group_name ?? key,
        imageUrl: event.group_image_url ?? null,
        count: 1,
      });
    }
  }

  const maxMonthCount = Math.max(...monthCounts);
  const busiestMonth = maxMonthCount > 0 ? monthCounts.indexOf(maxMonthCount) + 1 : null;
  const groups = [...groupsByKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'));

  const topKeywords = [...keywordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_KEYWORDS_LIMIT)
    .map(([keyword]) => keyword);

  return { eventCount: events.length, groups, monthCounts, busiestMonth, topKeywords };
}

export function buildRecapShareText(year: number, stats: RecapStats): string {
  if (stats.groups.length === 0) {
    return `${year}年は山梨のITコミュニティのイベントに${stats.eventCount}回参加しました!`;
  }
  return `${year}年は山梨のITコミュニティ${stats.groups.length}つで、${stats.eventCount}回のイベントに参加しました!`;
}

export function buildRecapHashtag(year: number): string {
  return `山梨ITコミュニティ${year}`;
}
