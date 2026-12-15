import { describe, it, expect } from 'vitest';
import {
  buildRecapShareText,
  buildRecapShareUrl,
  buildRecapStats,
  decodeRecapUids,
  encodeRecapUids,
  getRecapSeasonYear,
  isRecapTargetEvent,
  MAX_RECAP_EVENTS,
} from './recap';
import type { ApiEvent } from '../types/events';

const CONNPASS_UID = 'event_399643@connpass.com';
const ARCHIVE_UID = 'kintone-cafe-yamanashi-2026-09-18-001@yamanashi-event-archive';

describe('encodeRecapUids / decodeRecapUids', () => {
  it('shortens connpass uids to their numeric id', () => {
    expect(encodeRecapUids([CONNPASS_UID])).toBe('399643');
  });

  it('round-trips connpass and non-connpass uids', () => {
    const uids = [CONNPASS_UID, ARCHIVE_UID];

    expect(decodeRecapUids(decodeURIComponent(encodeRecapUids(uids)))).toEqual(uids);
  });

  it('returns an empty list for a missing or empty param', () => {
    expect(decodeRecapUids(null)).toEqual([]);
    expect(decodeRecapUids('')).toEqual([]);
    expect(decodeRecapUids(',,')).toEqual([]);
  });

  it('removes duplicates and caps the number of uids', () => {
    expect(decodeRecapUids('1,1,2')).toEqual(['event_1@connpass.com', 'event_2@connpass.com']);

    const many = Array.from({ length: MAX_RECAP_EVENTS + 10 }, (_, i) => String(i)).join(',');
    expect(decodeRecapUids(many)).toHaveLength(MAX_RECAP_EVENTS);
  });
});

describe('buildRecapShareUrl', () => {
  it('builds a recap url that URLSearchParams decodes back to the uids', () => {
    const url = new URL(buildRecapShareUrl(2026, [CONNPASS_UID, ARCHIVE_UID]));

    expect(url.pathname).toBe('/recap/2026');
    expect(decodeRecapUids(url.searchParams.get('e'))).toEqual([CONNPASS_UID, ARCHIVE_UID]);
  });
});

describe('getRecapSeasonYear', () => {
  it('returns the current year in December', () => {
    expect(getRecapSeasonYear(new Date(2026, 11, 14))).toBe(2026);
  });

  it('returns the previous year in January', () => {
    expect(getRecapSeasonYear(new Date(2027, 0, 31))).toBe(2026);
  });

  it('returns null outside the season', () => {
    expect(getRecapSeasonYear(new Date(2026, 1, 1))).toBeNull();
    expect(getRecapSeasonYear(new Date(2026, 10, 30))).toBeNull();
  });
});

describe('isRecapTargetEvent', () => {
  const now = new Date('2026-12-14T12:00:00+09:00');
  const base = { started_at: '2026-12-01T19:00:00+09:00', open_status: 'close' } as ApiEvent;

  it('includes events that have already started', () => {
    expect(isRecapTargetEvent(base, now)).toBe(true);
  });

  it('excludes future and cancelled events', () => {
    expect(isRecapTargetEvent({ ...base, started_at: '2026-12-20T19:00:00+09:00' }, now)).toBe(false);
    expect(isRecapTargetEvent({ ...base, open_status: 'cancelled' }, now)).toBe(false);
  });
});

describe('buildRecapStats', () => {
  const events = [
    { uid: 'a', started_at: '2026-03-01T10:00:00+09:00', group_key: 'g1', group_name: 'G1', group_image_url: 'g1.png', keywords: ['AI', 'Python'] },
    { uid: 'b', started_at: '2026-03-15T10:00:00+09:00', group_key: 'g1', group_name: 'G1', keywords: ['AI'] },
    { uid: 'c', started_at: '2026-07-01T10:00:00+09:00', group_key: 'g2', group_name: 'G2' },
    { uid: 'd', started_at: '2026-08-01T10:00:00+09:00', group_key: null, group_name: null },
  ];

  it('counts events, groups and months', () => {
    const stats = buildRecapStats(events);

    expect(stats.eventCount).toBe(4);
    expect(stats.groups.map((group) => [group.key, group.count])).toEqual([['g1', 2], ['g2', 1]]);
    expect(stats.groups[0].imageUrl).toBe('g1.png');
    expect(stats.monthCounts[2]).toBe(2);
    expect(stats.busiestMonth).toBe(3);
    expect(stats.topKeywords).toEqual(['AI', 'Python']);
  });

  it('handles an empty list', () => {
    const stats = buildRecapStats([]);

    expect(stats.eventCount).toBe(0);
    expect(stats.groups).toEqual([]);
    expect(stats.busiestMonth).toBeNull();
    expect(stats.topKeywords).toEqual([]);
  });
});

describe('buildRecapShareText', () => {
  it('mentions the event and community counts', () => {
    const stats = buildRecapStats([
      { uid: 'a', started_at: '2026-03-01T10:00:00+09:00', group_key: 'g1', group_name: 'G1' },
    ]);

    expect(buildRecapShareText(2026, stats)).toBe('2026年は山梨のITコミュニティ1つで、1回のイベントに参加しました!');
  });
});
