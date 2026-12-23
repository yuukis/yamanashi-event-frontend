import { describe, it, expect } from 'vitest';
import { buildCurrentYearArchivePath, buildYearArchivePath, buildYearGroupArchivePath } from './yearArchive';

describe('yearArchive', () => {
  it('builds the /events/:year path', () => {
    expect(buildYearArchivePath(2019)).toBe('/events/2019');
  });

  it('builds a year path filtered by one community, encoding the key', () => {
    expect(buildYearGroupArchivePath(2025, 'aibase')).toBe('/events/2025?group=aibase');
    expect(buildYearGroupArchivePath(2025, 'a b/c')).toBe('/events/2025?group=a%20b%2Fc');
  });

  it('opens the current year, also right after the new year', () => {
    expect(buildCurrentYearArchivePath(new Date(2026, 11, 24))).toBe('/events/2026');
    expect(buildCurrentYearArchivePath(new Date(2027, 0, 2))).toBe('/events/2027');
  });
});
