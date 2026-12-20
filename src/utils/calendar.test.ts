import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { buildCalendarDays, buildEventsByDate, clampMonthOffset, getMonthOffsetRange, useTodayDate } from './calendar';

describe('buildCalendarDays', () => {
  it('builds a 42-day grid starting on the Sunday on/before the 1st, covering the whole month', () => {
    const days = buildCalendarDays(new Date(2026, 0, 1));

    expect(days).toHaveLength(42);
    expect(days[0].date.getDay()).toBe(0);
    expect(days[0].key).toBe('2025-12-28');
    expect(days.some((day) => day.key === '2026-01-01' && day.isCurrentMonth)).toBe(true);
    expect(days.filter((day) => day.isCurrentMonth)).toHaveLength(31);
  });
});

describe('buildEventsByDate', () => {
  it('groups events by their started_at date, limited to the visible calendar days', () => {
    const calendarDays = buildCalendarDays(new Date(2026, 0, 1));
    const inMonth = { uid: 'a', started_at: '2026-01-15T10:00:00+09:00' };
    const outOfGrid = { uid: 'b', started_at: '2099-01-15T10:00:00+09:00' };

    const eventsByDate = buildEventsByDate([inMonth, outOfGrid], calendarDays);

    expect(eventsByDate.get('2026-01-15')).toEqual([inMonth]);
    expect(eventsByDate.size).toBe(1);
  });

  it('sorts same-day events by started_at ascending', () => {
    const calendarDays = buildCalendarDays(new Date(2026, 0, 1));
    const later = { uid: 'later', started_at: '2026-01-15T18:00:00+09:00' };
    const earlier = { uid: 'earlier', started_at: '2026-01-15T09:00:00+09:00' };

    const eventsByDate = buildEventsByDate([later, earlier], calendarDays);

    expect(eventsByDate.get('2026-01-15')?.map((e) => e.uid)).toEqual(['earlier', 'later']);
  });
});

describe('getMonthOffsetRange', () => {
  const today = new Date(2026, 0, 10);

  it('spans from the earliest to the latest event month, relative to the current month', () => {
    const range = getMonthOffsetRange([
      { started_at: '2026-03-05T19:00:00+09:00' },
      { started_at: '2025-08-02T09:00:00+09:00' },
      { started_at: '2026-01-20T19:00:00+09:00' },
    ], today);

    expect(range).toEqual({ min: -5, max: 2 });
  });

  it('ignores events whose started_at cannot be parsed', () => {
    const range = getMonthOffsetRange([
      { started_at: '' },
      { started_at: 'not a date' },
      { started_at: '2026-03-05T19:00:00+09:00' },
    ], today);

    expect(range).toEqual({ min: 0, max: 2 });
  });

  it('always includes the current month', () => {
    expect(getMonthOffsetRange([], today)).toEqual({ min: 0, max: 0 });
    expect(getMonthOffsetRange([{ started_at: '2026-04-01T10:00:00+09:00' }], today)).toEqual({ min: 0, max: 3 });
    expect(getMonthOffsetRange([{ started_at: '2025-10-01T10:00:00+09:00' }], today)).toEqual({ min: -3, max: 0 });
  });
});

describe('clampMonthOffset', () => {
  it('keeps the offset inside the range', () => {
    const range = { min: -2, max: 1 };

    expect(clampMonthOffset(-5, range)).toBe(-2);
    expect(clampMonthOffset(0, range)).toBe(0);
    expect(clampMonthOffset(3, range)).toBe(1);
  });
});

describe('useTodayDate', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the current date on mount', () => {
    vi.setSystemTime(new Date('2026-01-10T12:00:00+09:00'));

    const { result } = renderHook(() => useTodayDate());

    expect(result.current.getFullYear()).toBe(2026);
    expect(result.current.getMonth()).toBe(0);
    expect(result.current.getDate()).toBe(10);
  });

  it('updates once the date rolls over past midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T23:59:59+09:00'));

    const { result } = renderHook(() => useTodayDate());
    expect(result.current.getDate()).toBe(10);

    act(() => {
      vi.setSystemTime(new Date('2026-01-11T00:00:01+09:00'));
      vi.advanceTimersByTime(2000);
    });

    expect(result.current.getDate()).toBe(11);
  });
});
