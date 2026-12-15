import { describe, it, expect } from 'vitest';
import {
  buildRecapShareText,
  buildRecapStats,
  buildRecapStyle,
  getRecapPlace,
  getRecapSeasonYear,
  getRecapTiming,
  isRecapTargetEvent,
  isRecapYear,
} from './recap';
import type { ApiEvent } from '../types/events';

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

  it('returns null in the seasons of other years', () => {
    expect(getRecapSeasonYear(new Date(2025, 11, 14))).toBeNull();
    expect(getRecapSeasonYear(new Date(2027, 11, 14))).toBeNull();
    expect(getRecapSeasonYear(new Date(2028, 0, 10))).toBeNull();
  });
});

describe('isRecapYear', () => {
  it('accepts only 2026', () => {
    expect(isRecapYear(2026)).toBe(true);
    expect(isRecapYear(2025)).toBe(false);
    expect(isRecapYear(2027)).toBe(false);
    expect(isRecapYear(NaN)).toBe(false);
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

describe('getRecapTiming', () => {
  it('classifies by the day and hour in Japan time', () => {
    expect(getRecapTiming('2026-12-12T13:00:00+09:00')).toBe('weekend');
    expect(getRecapTiming('2026-12-14T19:00:00+09:00')).toBe('weekdayNight');
    expect(getRecapTiming('2026-12-14T10:00:00+09:00')).toBe('weekdayDay');
  });

  it('uses Japan time even when the timestamp is in UTC', () => {
    expect(getRecapTiming('2026-12-11T16:00:00Z')).toBe('weekend');
  });
});

describe('getRecapPlace', () => {
  it('treats events with an address as offline', () => {
    expect(getRecapPlace({ place: '甲府市', address: '山梨県甲府市' })).toBe('offline');
  });

  it('treats the online label or a missing place as online', () => {
    expect(getRecapPlace({ place: 'オンライン', address: null })).toBe('online');
    expect(getRecapPlace({ place: null, address: null })).toBe('online');
  });
});

describe('buildRecapStyle', () => {
  const offlineWeekend = { started_at: '2026-12-12T13:00:00+09:00', place: '会場', address: '甲府市' };
  const onlineNight = { started_at: '2026-12-14T19:00:00+09:00', place: 'オンライン', address: null };

  it('names the dominant timing and place', () => {
    expect(buildRecapStyle([offlineWeekend, offlineWeekend, offlineWeekend])?.name).toBe('週末現地派');
    expect(buildRecapStyle([onlineNight, onlineNight, offlineWeekend])?.name).toBe('平日夜オンライン派');
  });

  it('falls back to mixed labels without a clear majority', () => {
    expect(buildRecapStyle([offlineWeekend, onlineNight])?.name).toBe('いつでもハイブリッド派');
  });

  it('counts each timing and place', () => {
    const style = buildRecapStyle([offlineWeekend, onlineNight, onlineNight]);

    expect(style?.timingCounts).toEqual({ weekend: 1, weekdayNight: 2, weekdayDay: 0 });
    expect(style?.placeCounts).toEqual({ offline: 1, online: 2 });
  });

  it('returns null for an empty list', () => {
    expect(buildRecapStyle([])).toBeNull();
  });
});

describe('buildRecapStats', () => {
  const events = [
    { uid: 'a', started_at: '2026-03-01T10:00:00+09:00', group_key: 'g1', group_name: 'G1', group_image_url: 'g1.png', keywords: ['AI', 'Python'] },
    { uid: 'b', started_at: '2026-03-15T10:00:00+09:00', group_key: 'g1', group_name: 'G1', keywords: ['AI'] },
    { uid: 'c', started_at: '2026-07-01T10:00:00+09:00', group_key: 'g2', group_name: 'G2' },
    { uid: 'd', started_at: '2026-08-01T10:00:00+09:00', group_key: null, group_name: null },
  ];

  it('counts events, groups and keywords', () => {
    const stats = buildRecapStats(events);

    expect(stats.eventCount).toBe(4);
    expect(stats.groups.map((group) => [group.key, group.count])).toEqual([['g1', 2], ['g2', 1]]);
    expect(stats.groups[0].imageUrl).toBe('g1.png');
    expect(stats.topKeywords).toEqual(['AI', 'Python']);
    expect(stats.style).not.toBeNull();
  });

  it('handles an empty list', () => {
    const stats = buildRecapStats([]);

    expect(stats.eventCount).toBe(0);
    expect(stats.groups).toEqual([]);
    expect(stats.topKeywords).toEqual([]);
    expect(stats.style).toBeNull();
  });
});

describe('buildRecapShareText', () => {
  it('mentions the counts and the participation style', () => {
    const stats = buildRecapStats([
      { uid: 'a', started_at: '2026-03-01T10:00:00+09:00', group_key: 'g1', group_name: 'G1', place: '会場', address: '甲府市' },
    ]);

    expect(buildRecapShareText(2026, stats)).toBe('2026年は山梨のITコミュニティ1つで、1回のイベントに参加しました!\n参加スタイルは「週末現地派」');
  });
});
