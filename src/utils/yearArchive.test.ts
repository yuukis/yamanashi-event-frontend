import { describe, it, expect } from 'vitest';
import { buildCurrentYearArchivePath, buildYearArchivePath, buildYearGroupArchivePath, getYearBeforeLoadedEvents } from './yearArchive';

describe('yearArchive', () => {
  it('builds the /events/:year path', () => {
    expect(buildYearArchivePath(2019)).toBe('/events/2019');
  });

  it('builds a year path filtered by one community, encoding the key', () => {
    expect(buildYearGroupArchivePath(2025, 'aibase')).toBe('/events/2025?group=aibase');
    expect(buildYearGroupArchivePath(2025, 'a b/c')).toBe('/events/2025?group=a%20b%2Fc');
  });

  it('carries only one filter, in the order group > keyword > area', () => {
    expect(buildYearArchivePath(2024, { area: 'kofu' })).toBe('/events/2024?area=kofu');
    expect(buildYearArchivePath(2024, { keyword: 'AI', area: 'kofu' })).toBe('/events/2024?keyword=AI');
    expect(buildYearArchivePath(2024, { group: 'g', keyword: 'AI', area: 'kofu' })).toBe('/events/2024?group=g');
    expect(buildYearArchivePath(2024, { group: null, keyword: null, area: null })).toBe('/events/2024');
  });

  it('adds the starred-only filter on top of the one filter', () => {
    expect(buildYearArchivePath(2024, { marked: true })).toBe('/events/2024?marked=1');
    expect(buildYearArchivePath(2024, { area: 'kofu', marked: true })).toBe('/events/2024?area=kofu&marked=1');
    expect(buildYearArchivePath(2024, { group: 'g', marked: false })).toBe('/events/2024?group=g');
  });

  it('opens the current year, also right after the new year', () => {
    expect(buildCurrentYearArchivePath(new Date(2026, 11, 24))).toBe('/events/2026');
    expect(buildCurrentYearArchivePath(new Date(2027, 0, 2))).toBe('/events/2027');
  });

  it('points "before these" to the year of the oldest loaded event, even right after the new year', () => {
    const events = [
      { started_at: '2027-01-05T19:00:00+09:00' },
      { started_at: '2026-12-31T23:30:00+09:00' },
      { started_at: '2026-11-20T19:00:00+09:00' },
    ];
    expect(getYearBeforeLoadedEvents(events, new Date(2027, 0, 10))).toBe(2026);
  });

  it('falls back to the current year when no events are loaded', () => {
    expect(getYearBeforeLoadedEvents([], new Date(2027, 0, 10))).toBe(2027);
  });
});
