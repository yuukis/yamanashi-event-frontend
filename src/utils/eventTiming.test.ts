import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useEventsByTiming } from './eventTiming';
import { makeEvent } from '../test/fixtures';

const uids = (events: { uid: string }[]) => events.map((event) => event.uid);

describe('useEventsByTiming', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T11:59:30+09:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sorts future events ascending and past events descending', () => {
    const events = [
      makeEvent({ uid: 'later', started_at: '2026-03-01T10:00:00+09:00', ended_at: '2026-03-01T12:00:00+09:00' }),
      makeEvent({ uid: 'older', started_at: '2025-11-01T10:00:00+09:00', ended_at: '2025-11-01T12:00:00+09:00', open_status: 'close' }),
      makeEvent({ uid: 'sooner', started_at: '2026-02-01T10:00:00+09:00', ended_at: '2026-02-01T12:00:00+09:00' }),
      makeEvent({ uid: 'newer', started_at: '2025-12-01T10:00:00+09:00', ended_at: '2025-12-01T12:00:00+09:00', open_status: 'close' }),
      makeEvent({ uid: 'cancelled', open_status: 'cancelled' }),
    ];

    const { result } = renderHook(() => useEventsByTiming(events));

    expect(uids(result.current.futureEvents)).toEqual(['sooner', 'later']);
    expect(uids(result.current.pastEvents)).toEqual(['newer', 'older']);
  });

  it('moves an event to the past list when it ends while the page stays open', () => {
    const events = [makeEvent({ uid: 'ongoing', open_status: 'open' })];
    const { result } = renderHook(() => useEventsByTiming(events));
    expect(uids(result.current.futureEvents)).toEqual(['ongoing']);

    act(() => {
      vi.advanceTimersByTime(60000);
    });

    expect(uids(result.current.futureEvents)).toEqual([]);
    expect(uids(result.current.pastEvents)).toEqual(['ongoing']);
  });
});
