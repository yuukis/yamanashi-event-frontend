import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { EventCalendarPanel } from './EventCalendarPanel';
import { makeEvent } from '../test/fixtures';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

describe('EventCalendarPanel', () => {
  beforeEach(() => {
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const rangeEvents = [
    makeEvent({ uid: 'past', started_at: '2025-11-20T19:00:00+09:00', ended_at: '2025-11-20T21:00:00+09:00' }),
    makeEvent({ uid: 'future', started_at: '2026-02-05T19:00:00+09:00', ended_at: '2026-02-05T21:00:00+09:00' }),
  ];

  it('limits navigation to the range of rangeEvents, not the (filtered) events', () => {
    renderWithChakra(
      <EventCalendarPanel events={[]} rangeEvents={rangeEvents} isLoading={false} errorMessage={''} />,
    );

    const nextButton = screen.getByLabelText('次月を表示');
    const prevButton = screen.getByLabelText('前月を表示');

    fireEvent.click(nextButton);
    expect(screen.getByText('2026年2月')).toBeInTheDocument();
    expect(nextButton).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(prevButton);
    fireEvent.click(prevButton);
    fireEvent.click(prevButton);
    expect(screen.getByText('2025年11月')).toBeInTheDocument();
    expect(prevButton).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows a link to the yearly archive only on the earliest month', () => {
    renderWithChakra(
      <EventCalendarPanel events={rangeEvents} isLoading={false} errorMessage={''} />,
    );

    expect(screen.queryByRole('link', { name: /アーカイブへ/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('前月を表示'));
    fireEvent.click(screen.getByLabelText('前月を表示'));

    expect(screen.getByRole('link', { name: 'これより前は 2025年のアーカイブへ →' }))
      .toHaveAttribute('href', '/events/2025');
  });

  it('points the archive link to the year of the earliest month, which also holds that whole month', () => {
    renderWithChakra(
      <EventCalendarPanel events={[]} isLoading={false} errorMessage={''} />,
    );

    expect(screen.getByRole('link', { name: 'これより前は 2026年のアーカイブへ →' }))
      .toHaveAttribute('href', '/events/2026');
  });

  it('keeps the active filter on the archive link', () => {
    renderWithChakra(
      <EventCalendarPanel events={[]} isLoading={false} errorMessage={''} archiveFilter={{ group: 'shingenpy' }} />,
    );

    expect(screen.getByRole('link', { name: 'これより前は 2026年のアーカイブへ →' }))
      .toHaveAttribute('href', '/events/2026?group=shingenpy');
  });

  it('hides the archive link while loading', () => {
    renderWithChakra(
      <EventCalendarPanel events={[]} isLoading errorMessage={''} />,
    );

    expect(screen.queryByRole('link', { name: /アーカイブへ/ })).not.toBeInTheDocument();
  });

  it('renders the notice under the month heading and no longer offers calendar subscription', () => {
    renderWithChakra(
      <EventCalendarPanel events={[]} isLoading={false} errorMessage={''} notice={<p>絞り込み中</p>} />,
    );

    expect(screen.getByText('絞り込み中')).toBeInTheDocument();
    expect(screen.queryByText('お使いのカレンダーアプリでも見られます')).not.toBeInTheDocument();
  });
});
