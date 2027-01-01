import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { MiniEventCalendar } from './MiniEventCalendar';
import { buildCalendarDays, buildEventsByDate } from '../utils/calendar';
import { updateMarkedEventsData } from '../utils/markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA, markEvent } from '../utils/markedEvents';

const MONTH_START = new Date(2026, 0, 1);
const TODAY_KEY = '2026-01-10';

describe('MiniEventCalendar', () => {
  it('highlights the day that has an event and shows its details in a tooltip', async () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const event = { uid: 'e1', title: '甲府もくもく会', started_at: '2026-01-15T19:00:00+09:00' };
    const eventsByDate = buildEventsByDate([event], calendarDays);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={eventsByDate}
                          isLoading={false}
                          errorMessage={''}
                          />,
    );

    const dayCell = screen.getByLabelText('1月15日 イベントあり');
    expect(dayCell).toBeInTheDocument();

    fireEvent.focus(dayCell);
    expect(await screen.findByText('甲府もくもく会')).toBeInTheDocument();
  });

  it('plainEmptyDays drops the white fill and border only on days without events', () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const event = { uid: 'e1', title: '甲府もくもく会', started_at: '2026-01-15T19:00:00+09:00' };
    const eventsByDate = buildEventsByDate([event], calendarDays);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={eventsByDate}
                          isLoading={false}
                          errorMessage={''}
                          onDayActivate={vi.fn()}
                          plainEmptyDays
                          />,
    );

    const TRANSPARENT = 'rgba(0, 0, 0, 0)';
    const emptyDay = getComputedStyle(screen.getByLabelText('1月14日'));
    expect(emptyDay.backgroundColor).toBe(TRANSPARENT);
    expect(emptyDay.borderTopColor).toBe(TRANSPARENT);
    const eventDay = getComputedStyle(screen.getByLabelText('1月15日 イベントあり'));
    // 淡い地にとけないよう、ライトでは一段濃い緑(secondary.400 #aee298)にする
    expect(eventDay.backgroundColor).toBe('rgb(174, 226, 152)');
    expect(eventDay.borderTopColor).not.toBe(TRANSPARENT);
    // 今日の赤い枠は残す
    expect(getComputedStyle(screen.getByLabelText('1月10日 今日')).borderTopColor).not.toBe(TRANSPARENT);
  });

  it('plainEmptyDays darkens the digits that would blend into the tint or the green', () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const events = [
      { uid: 'e1', title: '前月のイベント', started_at: '2025-12-29T19:00:00+09:00' },
      { uid: 'e2', title: '今日のイベント', started_at: '2026-01-10T19:00:00+09:00' },
    ];
    const eventsByDate = buildEventsByDate(events, calendarDays);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={eventsByDate}
                          isLoading={false}
                          errorMessage={''}
                          onDayActivate={vi.fn()}
                          plainEmptyDays
                          />,
    );

    // 前後の月の日: イベントなしは fg.faint(gray.400)、イベントありは fg.subtle(gray.500)
    expect(getComputedStyle(screen.getByLabelText('12月28日')).color).toBe('rgb(160, 174, 192)');
    expect(getComputedStyle(screen.getByLabelText('12月29日 イベントあり')).color).toBe('rgb(113, 128, 150)');
    // イベントのある今日は、緑の上でも読めるよう一段濃い赤(impact.800)
    expect(getComputedStyle(screen.getByLabelText('1月10日 今日 イベントあり')).color).toBe('rgb(170, 54, 44)');
  });

  it('marks today with the "今日" accessible label', () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const eventsByDate = buildEventsByDate([], calendarDays);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={eventsByDate}
                          isLoading={false}
                          errorMessage={''}
                          />,
    );

    expect(screen.getByLabelText('1月10日 今日')).toBeInTheDocument();
  });

  it('calls onDayActivate with the day\'s events when a day with events is clicked', () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const event = { uid: 'e1', title: '甲府もくもく会', started_at: '2026-01-15T19:00:00+09:00' };
    const eventsByDate = buildEventsByDate([event], calendarDays);
    const onDayActivate = vi.fn();

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={eventsByDate}
                          isLoading={false}
                          errorMessage={''}
                          onDayActivate={onDayActivate}
                          />,
    );

    fireEvent.click(screen.getByLabelText('1月15日 イベントあり'));

    expect(onDayActivate).toHaveBeenCalledWith([event], '2026-01-15');
  });

  it('is not clickable when onDayActivate is not provided', () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const event = { uid: 'e1', title: '甲府もくもく会', started_at: '2026-01-15T19:00:00+09:00' };
    const eventsByDate = buildEventsByDate([event], calendarDays);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={eventsByDate}
                          isLoading={false}
                          errorMessage={''}
                          />,
    );

    expect(screen.queryByRole('button', { name: /1月15日/ })).not.toBeInTheDocument();
  });

  it('shows a loading message while isLoading is true', () => {
    const calendarDays = buildCalendarDays(MONTH_START);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={new Map()}
                          isLoading={true}
                          errorMessage={''}
                          />,
    );

    expect(screen.getByText('イベント日を読み込み中です')).toBeInTheDocument();
  });

  it('shows an error message when errorMessage is set', () => {
    const calendarDays = buildCalendarDays(MONTH_START);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={new Map()}
                          isLoading={false}
                          errorMessage={'Network Error'}
                          />,
    );

    expect(screen.getByText('イベント日を取得できませんでした')).toBeInTheDocument();
  });

  it('still renders all 42 day cells and the weekday header row when fillHeight is enabled', () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const eventsByDate = buildEventsByDate([], calendarDays);

    renderWithChakra(
      <MiniEventCalendar calendarDays={calendarDays}
                          todayKey={TODAY_KEY}
                          eventsByDate={eventsByDate}
                          isLoading={false}
                          errorMessage={''}
                          fillHeight
                          />,
    );

    expect(screen.getByText('日')).toBeInTheDocument();
    expect(screen.getByLabelText('1月10日 今日')).toBeInTheDocument();
    expect(screen.getAllByText(/^\d{1,2}$/)).toHaveLength(42);
  });

  describe('星を付けたイベントのある日', () => {
    const calendarDays = buildCalendarDays(MONTH_START);
    const marked = { uid: 'marked', title: '夜の勉強会', started_at: '2026-01-15T19:00:00+09:00' };
    const other = { uid: 'other', title: '朝のもくもく会', started_at: '2026-01-15T10:00:00+09:00' };
    const eventsByDate = buildEventsByDate([marked, other], calendarDays);

    afterEach(() => {
      updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    });

    function renderCalendar(showMarks: boolean) {
      updateMarkedEventsData(() => markEvent(EMPTY_MARKED_EVENTS_DATA, 'marked', new Date()));
      renderWithChakra(
        <MiniEventCalendar calendarDays={calendarDays}
                            todayKey={TODAY_KEY}
                            eventsByDate={eventsByDate}
                            isLoading={false}
                            errorMessage={''}
                            showMarks={showMarks}
                            />,
      );
    }

    it('showMarks のときは、その日に星があることを伝え、説明では星を付けたイベントにだけ星を添える', async () => {
      renderCalendar(true);

      const dayCell = screen.getByLabelText('1月15日 イベントあり 星を付けたイベントあり');
      fireEvent.focus(dayCell);

      const markedLine = (await screen.findByText('夜の勉強会')).closest('p')!;
      expect(within(markedLine).getByRole('img', { name: '星' })).toBeInTheDocument();
      const otherLine = screen.getByText('朝のもくもく会').closest('p')!;
      expect(within(otherLine).queryByRole('img', { name: '星' })).not.toBeInTheDocument();
    });

    it('showMarks を渡さない使い方(ブログパーツ)では、星を出さない', async () => {
      renderCalendar(false);

      const dayCell = screen.getByLabelText('1月15日 イベントあり');
      fireEvent.focus(dayCell);
      await screen.findByText('夜の勉強会');
      expect(screen.queryByRole('img', { name: '星' })).not.toBeInTheDocument();
    });
  });
});
