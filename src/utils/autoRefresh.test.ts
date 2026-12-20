import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { AUTO_REFRESH_INTERVAL_MS, useAutoRefresh } from './autoRefresh';

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useAutoRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    setHidden(false);
    vi.useRealTimers();
  });

  it('refreshes once per interval while the page stays visible', () => {
    const refresh = vi.fn();
    renderHook(() => useAutoRefresh(refresh));

    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS - 1);
    expect(refresh).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('pauses while hidden and refreshes as soon as the page is visible again', () => {
    const refresh = vi.fn();
    renderHook(() => useAutoRefresh(refresh));

    setHidden(true);
    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS * 3);
    expect(refresh).not.toHaveBeenCalled();

    setHidden(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not refresh when the page was hidden only briefly', () => {
    const refresh = vi.fn();
    renderHook(() => useAutoRefresh(refresh));

    setHidden(true);
    vi.advanceTimersByTime(60000);
    setHidden(false);

    expect(refresh).not.toHaveBeenCalled();
  });

  it('stops after unmount', () => {
    const refresh = vi.fn();
    const { unmount } = renderHook(() => useAutoRefresh(refresh));
    unmount();

    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS);
    expect(refresh).not.toHaveBeenCalled();
  });
});
