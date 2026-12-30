import { describe, it, expect } from 'vitest';
import { EVENT_REPORTS, type EventReport } from '../data/eventReports';
import { formatReportDate, formatReportSource, getGroupEventReports, groupReportsByYear, sortReportsByNewest } from './eventReports';

function makeReport(overrides: Partial<EventReport> = {}): EventReport {
  return {
    url: 'https://example.com/report',
    title: '開催しました',
    publishedAt: '2026-07-07',
    community: 'テック無尽',
    communityKey: 'techmujin',
    source: 'note',
    ...overrides,
  };
}

describe('EVENT_REPORTS', () => {
  it('lists each article only once', () => {
    const urls = EVENT_REPORTS.map((report) => report.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it.each(EVENT_REPORTS.map((report) => [report.title, report] as const))('has valid values: %s', (_title, report) => {
    expect(new URL(report.url).protocol).toBe('https:');
    if (report.imageUrl !== undefined) {
      expect(new URL(report.imageUrl).protocol).toBe('https:');
    }
    // 2026-02-30 のような存在しない日付は、変換すると別の日付になるか例外になる
    expect(new Date(`${report.publishedAt}T00:00:00Z`).toISOString().slice(0, 10)).toBe(report.publishedAt);
    for (const value of [report.title, report.community, report.communityKey, report.source]) {
      expect(value.trim()).not.toBe('');
    }
  });
});

describe('sortReportsByNewest', () => {
  it('sorts by publication date without changing the input', () => {
    const older = makeReport({ url: 'https://example.com/1', publishedAt: '2025-12-31' });
    const newer = makeReport({ url: 'https://example.com/2', publishedAt: '2026-01-01' });
    const input = [older, newer];

    expect(sortReportsByNewest(input)).toEqual([newer, older]);
    expect(input).toEqual([older, newer]);
  });
});

describe('getGroupEventReports', () => {
  it('returns only the reports of the community, newest first', () => {
    const reports = getGroupEventReports('ura-techmujin');

    expect(reports.length).toBeGreaterThan(0);
    expect(reports.every((report) => report.communityKey === 'ura-techmujin')).toBe(true);
    expect(reports).toEqual(sortReportsByNewest(reports));
    expect(reports).toHaveLength(EVENT_REPORTS.filter((report) => report.community === '裏テック無尽').length);
  });

  it('returns nothing for a community without reports', () => {
    expect(getGroupEventReports('no-reports')).toEqual([]);
  });
});

describe('groupReportsByYear', () => {
  it('groups by year, newest first, and skips years without reports', () => {
    const reports = ['2023-06-10', '2026-04-30', '2026-11-30']
      .map((publishedAt) => makeReport({ url: `https://example.com/${publishedAt}`, publishedAt }));

    expect(groupReportsByYear(reports).map(({ year, reports: items }) => [year, items.map((item) => item.publishedAt)]))
      .toEqual([[2026, ['2026-11-30', '2026-04-30']], [2023, ['2023-06-10']]]);
  });
});

describe('formatting', () => {
  it('formats the date with or without the year', () => {
    expect(formatReportDate('2026-07-07')).toBe('7月7日');
    expect(formatReportDate('2026-07-07', { withYear: true })).toBe('2026年7月7日');
  });

  it('adds the author only when there is one', () => {
    expect(formatReportSource(makeReport())).toBe('note');
    expect(formatReportSource(makeReport({ author: '著者' }))).toBe('note · 著者');
  });
});
