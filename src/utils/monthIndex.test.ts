import { describe, it, expect } from 'vitest';
import { buildMonthIndex } from './monthIndex';

describe('buildMonthIndex', () => {
  it('returns twelve empty months when there are no events', () => {
    const entries = buildMonthIndex([], 2025);

    expect(entries).toHaveLength(12);
    expect(entries.map((entry) => entry.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(entries.every((entry) => entry.count === 0 && entry.firstDateKey === null)).toBe(true);
  });

  it('counts events per month and keeps the earliest date regardless of input order', () => {
    const entries = buildMonthIndex([
      { started_at: '2025-03-20T19:00:00+09:00' },
      { started_at: '2025-03-05T19:00:00+09:00' },
      { started_at: '2025-12-31T23:00:00+09:00' },
    ], 2025);

    expect(entries[2]).toEqual({ month: 3, count: 2, firstDateKey: '2025-03-05' });
    expect(entries[11]).toEqual({ month: 12, count: 1, firstDateKey: '2025-12-31' });
    expect(entries[0].count).toBe(0);
  });

  it('ignores events from other years and unparsable dates', () => {
    const entries = buildMonthIndex([
      { started_at: '2024-03-01T10:00:00+09:00' },
      { started_at: 'not-a-date' },
      { started_at: '2025-03-01T10:00:00+09:00' },
    ], 2025);

    expect(entries[2]).toEqual({ month: 3, count: 1, firstDateKey: '2025-03-01' });
    expect(entries.reduce((sum, entry) => sum + entry.count, 0)).toBe(1);
  });
});
