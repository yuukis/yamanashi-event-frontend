import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { renderWithChakra } from '../test/test-utils';
import WidgetNextEvent from './WidgetNextEvent';
import { makeEvent, makeGroupDetail } from '../test/fixtures';
import { fetchGroup, fetchGroupEvents } from '../utils/api';
import type { ApiEvent } from '../types/events';

vi.mock('../utils/api', () => ({
  fetchGroup: vi.fn(),
  fetchGroupEvents: vi.fn(),
}));

const NO_EVENT_TEXT = '現在予定されているイベントはありません。';

function mockEvents(events: ApiEvent[]) {
  vi.mocked(fetchGroupEvents).mockResolvedValue({
    events, lastModified: null, page: null, perPage: null, totalCount: null, totalPages: null,
  });
}

async function renderWidget() {
  renderWithChakra(
    <MemoryRouter initialEntries={['/widgets/group-1']}>
      <Routes>
        <Route path={'/widgets/:groupKey'} element={<WidgetNextEvent />} />
      </Routes>
    </MemoryRouter>,
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe('WidgetNextEvent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T11:59:30+09:00'));
    vi.mocked(fetchGroup).mockReset().mockResolvedValue(makeGroupDetail());
    vi.mocked(fetchGroupEvents).mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('skips an ended event whose open_status has not been updated yet', async () => {
    mockEvents([
      makeEvent({ uid: 'ended', title: 'Ended', started_at: '2026-01-10T09:00:00+09:00', ended_at: '2026-01-10T11:00:00+09:00' }),
      makeEvent({ uid: 'next', title: 'Next', started_at: '2026-02-01T09:00:00+09:00', ended_at: '2026-02-01T11:00:00+09:00' }),
    ]);

    await renderWidget();

    expect(screen.getByRole('link', { name: 'Next' })).toBeInTheDocument();
    expect(fetchGroup).not.toHaveBeenCalled();
  });

  it('switches to the empty state when the last event ends while displayed', async () => {
    mockEvents([makeEvent({ title: 'Ongoing' })]);

    await renderWidget();
    expect(screen.getByRole('link', { name: 'Ongoing' })).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });

    expect(screen.queryByRole('link', { name: 'Ongoing' })).not.toBeInTheDocument();
    expect(screen.getByText(NO_EVENT_TEXT)).toBeInTheDocument();
    expect(fetchGroup).toHaveBeenCalledTimes(1);
  });

  it('shows the error when fetching events fails', async () => {
    vi.mocked(fetchGroupEvents).mockRejectedValue(new Error('Network Error'));

    await renderWidget();

    expect(screen.getByText('Network Error')).toBeInTheDocument();
  });

  it('still shows the empty state when the group cannot be fetched after the last event ends', async () => {
    mockEvents([makeEvent({ title: 'Ongoing' })]);
    vi.mocked(fetchGroup).mockRejectedValue(new Error('Network Error'));

    await renderWidget();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });

    expect(screen.getByText(NO_EVENT_TEXT)).toBeInTheDocument();
    expect(screen.queryByText('Network Error')).not.toBeInTheDocument();
    expect(fetchGroup).toHaveBeenCalledTimes(1);
  });
});
