import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { YearActivityGrid } from './YearActivityGrid';
import type { ApiEvent } from '../types/events';

function makeEvent(uid: string, title: string, started_at: string, open_status = 'close'): ApiEvent {
  return { uid, title, event_url: 'https://example.com', started_at, ended_at: started_at, updated_at: started_at, open_status };
}

const EVENTS = [
  makeEvent('e1', '甲府もくもく会', '2026-05-17T10:00:00+09:00'),
  makeEvent('e2', 'AI BASE', '2026-05-17T13:00:00+09:00'),
  makeEvent('e3', 'コーダー道場', '2026-06-21T09:30:00+09:00'),
  makeEvent('e4', 'テック無尽 忘年会', '2026-12-27T18:00:00+09:00', 'preopen'),
];

describe('YearActivityGrid', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 19, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the day\'s events in a tooltip on focus', async () => {
    renderWithChakra(<YearActivityGrid year={2026} events={EVENTS} isLoading={false} onDayActivate={vi.fn()} />);

    fireEvent.focus(screen.getByRole('button', { name: /^5月17日\(日\) 2件/ }));

    expect(await screen.findByText('甲府もくもく会')).toBeInTheDocument();
    expect(screen.getByText('AI BASE')).toBeInTheDocument();
  });

  it('keeps days whose events are all filtered out as gray, non-interactive cells', () => {
    const filtered = EVENTS.filter((event) => event.uid !== 'e3');
    const { container } = renderWithChakra(
      <YearActivityGrid year={2026} events={filtered} allEvents={EVENTS} isLoading={false} onDayActivate={vi.fn()} />,
    );

    expect(screen.queryByRole('button', { name: /^6月21日/ })).not.toBeInTheDocument();
    expect(container.querySelector('[data-activity-day="2026-06-21"]')).toHaveAttribute('data-hidden-events', 'true');
    expect(container.querySelector('[data-activity-day="2026-06-22"]')).not.toHaveAttribute('data-hidden-events');
  });

  it('labels days that still have upcoming events', () => {
    renderWithChakra(<YearActivityGrid year={2026} events={EVENTS} isLoading={false} onDayActivate={vi.fn()} />);

    expect(screen.getByRole('button', { name: /^12月27日\(日\) 1件・開催予定/ })).toBeInTheDocument();
  });

  it('jumps to the clicked day', () => {
    const onDayActivate = vi.fn();
    renderWithChakra(<YearActivityGrid year={2026} events={EVENTS} isLoading={false} onDayActivate={onDayActivate} />);

    fireEvent.click(screen.getByRole('button', { name: /^6月21日/ }));

    expect(onDayActivate).toHaveBeenCalledWith('2026-06-21');
  });

  it('keeps a single tab stop on the latest past event day and moves between event days with arrow keys', () => {
    renderWithChakra(<YearActivityGrid year={2026} events={EVENTS} isLoading={false} onDayActivate={vi.fn()} />);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    const june21 = screen.getByRole('button', { name: /^6月21日/ });
    expect(buttons.filter((button) => button.tabIndex === 0)).toEqual([june21]);

    june21.focus();
    fireEvent.keyDown(june21, { key: 'ArrowLeft' });

    const may17 = screen.getByRole('button', { name: /^5月17日/ });
    expect(may17).toHaveFocus();
    expect(may17.tabIndex).toBe(0);
    expect(june21.tabIndex).toBe(-1);
  });

  it('renders only day cells for event days as buttons', () => {
    renderWithChakra(<YearActivityGrid year={2026} events={[]} isLoading={false} onDayActivate={vi.fn()} />);

    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('group', { name: '2026年の日別の開催数' })).toBeInTheDocument();
  });
});
