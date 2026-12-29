import type { ApiEvent } from '../types/events';
import { REGION_NAME, SITE_URL } from './site';

export const RECAP_YEAR = 2026;

const ONLINE_PLACE_LABEL = 'オンライン';
const WEEKDAY_NIGHT_START_HOUR = 17;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DOMINANT_SHARE = 0.6;
const TOP_KEYWORDS_LIMIT = 6;

export function isRecapYear(year: number): boolean {
  return year === RECAP_YEAR;
}

export function buildRecapPath(year: number): string {
  return `/recap/${year}`;
}

export function buildRecapUrl(year: number): string {
  return `${SITE_URL}${buildRecapPath(year)}`;
}

export function getRecapSeasonYear(now: Date): number | null {
  const month = now.getMonth() + 1;
  const seasonYear = month === 12 ? now.getFullYear() : month === 1 ? now.getFullYear() - 1 : null;
  return seasonYear !== null && isRecapYear(seasonYear) ? seasonYear : null;
}

export function isRecapTargetEvent(event: ApiEvent, now: Date): boolean {
  return event.open_status !== 'cancelled' && new Date(event.started_at).getTime() <= now.getTime();
}

export type RecapTiming = 'weekend' | 'weekdayNight' | 'weekdayDay';
export type RecapPlace = 'offline' | 'online';

export function getRecapTiming(startedAt: string): RecapTiming {
  const jst = new Date(new Date(startedAt).getTime() + JST_OFFSET_MS);
  const day = jst.getUTCDay();
  if (day === 0 || day === 6) {
    return 'weekend';
  }
  return jst.getUTCHours() >= WEEKDAY_NIGHT_START_HOUR ? 'weekdayNight' : 'weekdayDay';
}

export function getRecapPlace(event: Pick<ApiEvent, 'place' | 'address'>): RecapPlace {
  const place = event.place?.trim() ?? '';
  const address = event.address?.trim() ?? '';
  return place === ONLINE_PLACE_LABEL || (!place && !address) ? 'online' : 'offline';
}

export type RecapStyle = {
  name: string;
  description: string;
  timingCounts: Record<RecapTiming, number>;
  placeCounts: Record<RecapPlace, number>;
};

const TIMING_LABELS: Record<RecapTiming, string> = {
  weekend: '週末',
  weekdayNight: '平日夜',
  weekdayDay: '平日昼',
};

const PLACE_LABELS: Record<RecapPlace, string> = {
  offline: '現地',
  online: 'オンライン',
};

const PLACE_DESCRIPTIONS: Record<RecapPlace | 'mixed', string> = {
  offline: '会場の熱気と、顔を合わせての交流を楽しむタイプ。',
  online: 'どこからでも、気になるテーマに飛び込むタイプ。',
  mixed: '現地もオンラインも、気分とテーマで使い分けるタイプ。',
};

function findDominant<K extends string>(counts: Record<K, number>, total: number): K | null {
  const entries = Object.entries(counts) as [K, number][];
  const [key, count] = entries.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  return total > 0 && count / total >= DOMINANT_SHARE ? key : null;
}

export function buildRecapStyle(events: Pick<ApiEvent, 'started_at' | 'place' | 'address'>[]): RecapStyle | null {
  if (events.length === 0) {
    return null;
  }
  const timingCounts: Record<RecapTiming, number> = { weekend: 0, weekdayNight: 0, weekdayDay: 0 };
  const placeCounts: Record<RecapPlace, number> = { offline: 0, online: 0 };
  for (const event of events) {
    timingCounts[getRecapTiming(event.started_at)] += 1;
    placeCounts[getRecapPlace(event)] += 1;
  }

  const timing = findDominant(timingCounts, events.length);
  const place = findDominant(placeCounts, events.length);
  const timingLabel = timing ? TIMING_LABELS[timing] : 'いつでも';
  const placeLabel = place ? PLACE_LABELS[place] : 'ハイブリッド';

  return {
    name: `${timingLabel}${placeLabel}派`,
    description: PLACE_DESCRIPTIONS[place ?? 'mixed'],
    timingCounts,
    placeCounts,
  };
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
  topKeywords: string[];
  style: RecapStyle | null;
};

type RecapEventInput = Pick<ApiEvent, 'uid' | 'started_at' | 'group_key' | 'group_name' | 'place' | 'address'> & {
  keywords?: string[] | null;
  group_image_url?: string | null;
};

export function buildRecapStats(events: RecapEventInput[]): RecapStats {
  const groupsByKey = new Map<string, RecapGroupStat>();
  const keywordCounts = new Map<string, number>();

  for (const event of events) {
    for (const keyword of event.keywords ?? []) {
      keywordCounts.set(keyword, (keywordCounts.get(keyword) ?? 0) + 1);
    }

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

  const groups = [...groupsByKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'));
  const topKeywords = [...keywordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_KEYWORDS_LIMIT)
    .map(([keyword]) => keyword);

  return { eventCount: events.length, groups, topKeywords, style: buildRecapStyle(events) };
}

export function buildRecapShareText(year: number, stats: RecapStats): string {
  const head = stats.groups.length === 0
    ? `${year}年は${REGION_NAME}のITコミュニティのイベントに${stats.eventCount}回参加しました!`
    : `${year}年は${REGION_NAME}のITコミュニティ${stats.groups.length}つで、${stats.eventCount}回のイベントに参加しました!`;
  return stats.style ? `${head}\n参加スタイルは「${stats.style.name}」` : head;
}

export function buildRecapHashtag(year: number): string {
  return `${REGION_NAME}ITコミュニティ${year}`;
}
