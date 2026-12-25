import { describe, it, expect } from 'vitest';
import { getDayOfWeekColor } from './dayOfWeek';

describe('getDayOfWeekColor', () => {
  it('colors Sunday red and Saturday blue, and leaves weekdays alone', () => {
    expect(getDayOfWeekColor('日')).toBe('fg.impact');
    expect(getDayOfWeekColor('土')).toBe('fg.primarySoft');
    for (const day of ['月', '火', '水', '木', '金']) {
      expect(getDayOfWeekColor(day)).toBeUndefined();
    }
  });
});
