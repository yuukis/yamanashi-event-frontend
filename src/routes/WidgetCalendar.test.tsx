import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithChakra } from '../test/test-utils';
import WidgetCalendar from './WidgetCalendar';
import { makeEvent } from '../test/fixtures';
import { fetchEvents } from '../utils/api';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));

vi.mock('../utils/api', () => ({
  fetchEvents: vi.fn(),
}));

function mockEvents(events: ReturnType<typeof makeEvent>[]) {
  vi.mocked(fetchEvents).mockResolvedValue({ events, lastModified: null });
}

describe('WidgetCalendar', () => {
  beforeEach(() => {
    vi.mocked(fetchEvents).mockReset();
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens a day overlay with a link to the primary source when a day with events is clicked', async () => {
    mockEvents([makeEvent({
      uid: 'event-1',
      title: '甲府もくもく会',
      event_url: 'https://example.com/event/1',
      started_at: '2026-01-15T19:00:00+09:00',
      ended_at: '2026-01-15T21:00:00+09:00',
    })]);
    renderWithChakra(<WidgetCalendar />);

    const day15 = await screen.findByLabelText(/^1月15日 イベントあり/);
    fireEvent.click(day15);

    const link = await screen.findByRole('link', { name: '甲府もくもく会' });
    expect(link).toHaveAttribute('href', 'https://example.com/event/1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('1月15日(木)')).toBeInTheDocument();
  });

  it('does not open an overlay when a day without events is clicked', async () => {
    mockEvents([]);
    renderWithChakra(<WidgetCalendar />);

    fireEvent.click(await screen.findByLabelText(/^1月10日 今日/));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the day overlay when the close button is clicked', async () => {
    mockEvents([makeEvent({ started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00' })]);
    renderWithChakra(<WidgetCalendar />);

    fireEvent.click(await screen.findByLabelText(/^1月15日 イベントあり/));
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the day overlay when the backdrop is clicked', async () => {
    const user = userEvent.setup();
    mockEvents([makeEvent({ started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00' })]);
    const { container } = renderWithChakra(<WidgetCalendar />);

    fireEvent.click(await screen.findByLabelText(/^1月15日 イベントあり/));
    await screen.findByRole('dialog');

    const overlay = container.ownerDocument.querySelector('.chakra-modal__content-container') as HTMLElement;
    await user.click(overlay);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the day overlay when Escape is pressed', async () => {
    mockEvents([makeEvent({ started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00' })]);
    renderWithChakra(<WidgetCalendar />);

    fireEvent.click(await screen.findByLabelText(/^1月15日 イベントあり/));
    const dialog = await screen.findByRole('dialog');

    fireEvent.keyDown(dialog, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('suppresses a tooltip whose open-delay timer was still pending when the day was clicked', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
    mockEvents([makeEvent({
      title: 'テストイベント',
      started_at: '2026-01-15T19:00:00+09:00',
      ended_at: '2026-01-15T21:00:00+09:00',
    })]);
    renderWithChakra(<WidgetCalendar />);

    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });

    const day15 = screen.getByLabelText(/^1月15日 イベントあり/);
    fireEvent.focus(day15);
    fireEvent.click(day15);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('keeps a tooltip suppressed for a grace period after the overlay closes, then re-enables it on a fresh hover', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
    mockEvents([makeEvent({
      title: 'テストイベント',
      started_at: '2026-01-15T19:00:00+09:00',
      ended_at: '2026-01-15T21:00:00+09:00',
    })]);
    renderWithChakra(<WidgetCalendar />);

    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });

    const day15 = screen.getByLabelText(/^1月15日 イベントあり/);
    fireEvent.click(day15);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.focus(day15);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    fireEvent.blur(day15);
    fireEvent.focus(day15);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('keeps the flex chain intact so the calendar grid can grow to fill the available height', async () => {
    mockEvents([]);
    renderWithChakra(<WidgetCalendar />);

    const wrapper = await screen.findByTestId('calendar-fill-wrapper');
    expect(getComputedStyle(wrapper).display).toBe('flex');
    expect(getComputedStyle(wrapper).flexDirection).toBe('column');
  });

  it('limits navigation to the months that have events and disables the buttons at the boundaries', async () => {
    mockEvents([
      makeEvent({ uid: 'past', started_at: '2025-11-20T19:00:00+09:00', ended_at: '2025-11-20T21:00:00+09:00' }),
      makeEvent({ uid: 'future', started_at: '2026-03-05T19:00:00+09:00', ended_at: '2026-03-05T21:00:00+09:00' }),
    ]);
    renderWithChakra(<WidgetCalendar />);

    const nextButton = await screen.findByLabelText('次月を表示');
    const prevButton = screen.getByLabelText('前月を表示');
    await waitFor(() => expect(nextButton).not.toHaveAttribute('aria-disabled'));

    fireEvent.click(nextButton);
    fireEvent.click(nextButton);
    expect(await screen.findByText('2026年3月')).toBeInTheDocument();
    expect(nextButton).toHaveAttribute('aria-disabled', 'true');

    for (let i = 0; i < 4; i++) {
      fireEvent.click(prevButton);
    }
    expect(await screen.findByText('2025年11月')).toBeInTheDocument();
    expect(prevButton).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the current month only when there are no events', async () => {
    mockEvents([]);
    renderWithChakra(<WidgetCalendar />);

    await waitFor(() => expect(fetchEvents).toHaveBeenCalled());
    expect(await screen.findByText('2026年1月')).toBeInTheDocument();
    expect(screen.getByLabelText('次月を表示')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByLabelText('前月を表示')).toHaveAttribute('aria-disabled', 'true');
  });

  it('lists every event of the day in the overlay, in the order provided', async () => {
    mockEvents([
      makeEvent({ uid: 'a', title: 'イベントA', started_at: '2026-01-15T09:00:00+09:00', ended_at: '2026-01-15T10:00:00+09:00' }),
      makeEvent({ uid: 'b', title: 'イベントB', started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T20:00:00+09:00' }),
    ]);
    renderWithChakra(<WidgetCalendar />);

    fireEvent.click(await screen.findByLabelText(/^1月15日 イベントあり/));

    expect(await screen.findByText('イベントA')).toBeInTheDocument();
    expect(screen.getByText('イベントB')).toBeInTheDocument();
  });
});
