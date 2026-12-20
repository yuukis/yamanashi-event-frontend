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

  it('refreshes once per interval while the page stays visible', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    renderHook(() => useAutoRefresh(refresh));

    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS - 1);
    expect(refresh).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('pauses while hidden and refreshes as soon as the page is visible again', () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    renderHook(() => useAutoRefresh(refresh));

    setHidden(true);
    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS * 3);
    expect(refresh).not.toHaveBeenCalled();

    setHidden(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not refresh when the page was hidden only briefly', () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    renderHook(() => useAutoRefresh(refresh));

    setHidden(true);
    vi.advanceTimersByTime(60000);
    setHidden(false);

    expect(refresh).not.toHaveBeenCalled();
  });

  it('retries a minute later after a failure, then returns to the normal interval', async () => {
    const refresh = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    renderHook(() => useAutoRefresh(refresh));

    await vi.advanceTimersByTimeAsync(AUTO_REFRESH_INTERVAL_MS);
    expect(refresh).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60000);
    expect(refresh).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(AUTO_REFRESH_INTERVAL_MS - 1);
    expect(refresh).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it('does not start another refresh while one is still running', async () => {
    const refresh = vi.fn(() => new Promise<void>(() => {}));
    renderHook(() => useAutoRefresh(refresh));

    await vi.advanceTimersByTimeAsync(AUTO_REFRESH_INTERVAL_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('stops after unmount', () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { unmount } = renderHook(() => useAutoRefresh(refresh));
    unmount();

    vi.advanceTimersByTime(AUTO_REFRESH_INTERVAL_MS);
    expect(refresh).not.toHaveBeenCalled();
  });
});
