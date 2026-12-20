import { describe, it, expect } from 'vitest';
import { buildYearActivityCells, formatYearActivityDayLabel, getTodayScrollLeft, isYearActivityDay } from './yearActivity';
import type { ApiEvent } from '../types/events';

function makeEvent(started_at: string, open_status = 'close'): ApiEvent {
  return {
    uid: started_at,
    title: `event ${started_at}`,
    event_url: 'https://example.com',
    started_at,
    ended_at: started_at,
    updated_at: started_at,
    open_status,
  };
}

const NOW = new Date('2026-12-19T12:00:00+09:00');

describe('buildYearActivityCells', () => {
  it('pads the first week so that January 1st sits on its weekday row', () => {
    // 2026-01-01 は木曜日
    const cells = buildYearActivityCells([], 2026, NOW);

    expect(cells.slice(0, 4).every((cell) => cell.dateKey === null)).toBe(true);
    expect(cells[4].dateKey).toBe('2026-01-01');
    expect(cells.filter(isYearActivityDay)).toHaveLength(365);
    expect(cells[cells.length - 1].dateKey).toBe('2026-12-31');
  });

  it('includes February 29th in leap years', () => {
    const days = buildYearActivityCells([], 2024, new Date('2024-12-31T12:00:00+09:00')).filter(isYearActivityDay);

    expect(days).toHaveLength(366);
    expect(days.some((day) => day.dateKey === '2024-02-29')).toBe(true);
  });

  it('groups events by day and caps the level at three', () => {
    const events = [
      makeEvent('2026-05-17T10:00:00+09:00'),
      makeEvent('2026-05-17T13:00:00+09:00'),
      makeEvent('2026-05-17T15:00:00+09:00'),
      makeEvent('2026-05-17T19:00:00+09:00'),
      makeEvent('2026-05-18T19:00:00+09:00'),
    ];

    const days = buildYearActivityCells(events, 2026, NOW).filter(isYearActivityDay);
    const may17 = days.find((day) => day.dateKey === '2026-05-17');
    const may18 = days.find((day) => day.dateKey === '2026-05-18');

    expect(may17?.events).toHaveLength(4);
    expect(may17?.level).toBe(3);
    expect(may18?.level).toBe(1);
    expect(days.find((day) => day.dateKey === '2026-05-19')?.level).toBe(0);
  });

  it('marks upcoming events, today and the days after today', () => {
    const events = [
      makeEvent('2026-12-19T10:00:00+09:00'),
      makeEvent('2026-12-27T13:00:00+09:00', 'preopen'),
    ];

    const days = buildYearActivityCells(events, 2026, NOW).filter(isYearActivityDay);
    const today = days.find((day) => day.dateKey === '2026-12-19');
    const upcoming = days.find((day) => day.dateKey === '2026-12-27');

    expect(today).toMatchObject({ isToday: true, isFuture: false, isUpcoming: false });
    expect(upcoming).toMatchObject({ isToday: false, isFuture: true, isUpcoming: true });
    expect(days.find((day) => day.dateKey === '2026-12-18')?.isFuture).toBe(false);
  });

  it('does not mark an ended event as upcoming while open_status lags behind', () => {
    const events = [makeEvent('2026-12-19T10:00:00+09:00', 'open')];

    const days = buildYearActivityCells(events, 2026, NOW).filter(isYearActivityDay);

    expect(days.find((day) => day.dateKey === '2026-12-19')?.isUpcoming).toBe(false);
  });

  it('flags days that only have events excluded by the current filter', () => {
    const shown = makeEvent('2026-03-01T10:00:00+09:00');
    const hidden = makeEvent('2026-03-08T10:00:00+09:00');

    const days = buildYearActivityCells([shown], 2026, NOW, [shown, hidden]).filter(isYearActivityDay);

    expect(days.find((day) => day.dateKey === '2026-03-01')).toMatchObject({ level: 1, hasHiddenEvents: false });
    expect(days.find((day) => day.dateKey === '2026-03-08')).toMatchObject({ level: 0, hasHiddenEvents: true });
    expect(days.find((day) => day.dateKey === '2026-03-15')?.hasHiddenEvents).toBe(false);
  });

  it('ignores events from other years and unparsable dates', () => {
    const events = [
      makeEvent('2025-12-31T19:00:00+09:00'),
      makeEvent('not-a-date'),
      makeEvent('2026-01-01T10:00:00+09:00'),
    ];

    const days = buildYearActivityCells(events, 2026, NOW).filter(isYearActivityDay);

    expect(days.reduce((sum, day) => sum + day.events.length, 0)).toBe(1);
  });
});

describe('getTodayScrollLeft', () => {
  it('scrolls so that today and the trailing space end at the right edge', () => {
    // 6月ごろ: 今日のマスの右端が 340px、表示幅 300px、右に 26px 残す
    expect(getTodayScrollLeft(340, 300, 26)).toBe(66);
  });

  it('stays at the left edge when today is already visible', () => {
    // 1月ごろ: 今日が左の方にあるならスクロールしない
    expect(getTodayScrollLeft(60, 300, 26)).toBe(0);
  });
});

describe('formatYearActivityDayLabel', () => {
  it('shows the date, weekday and count', () => {
    const label = formatYearActivityDayLabel({
      dateKey: '2026-05-17',
      events: [makeEvent('2026-05-17T10:00:00+09:00'), makeEvent('2026-05-17T13:00:00+09:00')],
      isUpcoming: false,
    });

    expect(label).toBe('5月17日(日) 2件');
  });

  it('notes days that still have upcoming events', () => {
    const label = formatYearActivityDayLabel({
      dateKey: '2026-12-27',
      events: [makeEvent('2026-12-27T13:00:00+09:00', 'preopen')],
      isUpcoming: true,
    });

    expect(label).toBe('12月27日(日) 1件・開催予定');
  });
});
