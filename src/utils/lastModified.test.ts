import { describe, it, expect } from 'vitest';
import { formatLastModified } from './lastModified';

const NOW = new Date('2026-12-25T15:30:00+09:00');

describe('formatLastModified', () => {
  it('今年なら「12月25日 12:18」と月日と時刻だけ(秒は出さない)', () => {
    expect(formatLastModified('Fri, 25 Dec 2026 03:18:24 GMT', NOW)).toBe('12月25日 12:18');
  });

  it('分は2桁にそろえる', () => {
    expect(formatLastModified('2026-01-05T09:05:00+09:00', NOW)).toBe('1月5日 9:05');
  });

  it('今年でなければ年も付ける', () => {
    expect(formatLastModified('2025-12-31T23:59:00+09:00', NOW)).toBe('2025年12月31日 23:59');
  });

  it('読めない値は null', () => {
    expect(formatLastModified('', NOW)).toBeNull();
    expect(formatLastModified('not a date', NOW)).toBeNull();
  });
});
