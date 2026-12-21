import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useWakeLock } from './wakeLock';

type FakeSentinel = { released: boolean; release: ReturnType<typeof vi.fn> };

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useWakeLock', () => {
  let sentinels: FakeSentinel[];
  let request: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sentinels = [];
    request = vi.fn(async () => {
      const sentinel: FakeSentinel = {
        released: false,
        release: vi.fn(async () => {
          sentinel.released = true;
        }),
      };
      sentinels.push(sentinel);
      return sentinel;
    });
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  });

  afterEach(() => {
    setHidden(false);
    // @ts-expect-error -- テストで足したものを消す
    delete navigator.wakeLock;
  });

  it('keeps the screen on while shown and lets it go when unmounted', async () => {
    const { unmount } = renderHook(() => useWakeLock());
    await act(async () => {});
    expect(request).toHaveBeenCalledWith('screen');

    unmount();
    expect(sentinels[0].release).toHaveBeenCalled();
  });

  it('takes it again when the tab comes back, since the browser drops it while hidden', async () => {
    renderHook(() => useWakeLock());
    await act(async () => {});

    sentinels[0].released = true;
    setHidden(true);
    expect(request).toHaveBeenCalledTimes(1);

    await act(async () => setHidden(false));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('carries on when the browser refuses', async () => {
    request.mockRejectedValueOnce(new Error('NotAllowedError'));
    const { unmount } = renderHook(() => useWakeLock());
    await act(async () => {});
    expect(() => unmount()).not.toThrow();
  });

  it('does nothing where Wake Lock is not available', () => {
    // @ts-expect-error -- 使えないブラウザを再現する
    delete navigator.wakeLock;
    expect(() => renderHook(() => useWakeLock()).unmount()).not.toThrow();
  });
});
