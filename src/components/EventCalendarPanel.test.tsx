import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { EventCalendarPanel } from './EventCalendarPanel';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

describe('EventCalendarPanel', () => {
  beforeEach(() => {
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the notice under the month heading and no longer offers calendar subscription', () => {
    renderWithChakra(
      <EventCalendarPanel events={[]} isLoading={false} errorMessage={''} notice={<p>絞り込み中</p>} />,
    );

    expect(screen.getByText('絞り込み中')).toBeInTheDocument();
    expect(screen.queryByText('お使いのカレンダーアプリでも見られます')).not.toBeInTheDocument();
  });
});
