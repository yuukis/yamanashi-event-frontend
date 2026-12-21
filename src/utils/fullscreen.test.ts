import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useFullscreen } from './fullscreen';

describe('useFullscreen', () => {
  let fullscreenElement: Element | null;

  beforeEach(() => {
    fullscreenElement = null;
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreenElement });
    document.documentElement.requestFullscreen = vi.fn(async () => {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    document.exitFullscreen = vi.fn(async () => {
      fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
  });

  afterEach(() => {
    // テストで足したものを消す
    // @ts-expect-error -- jsdom にはないプロパティ
    delete document.fullscreenElement;
    // @ts-expect-error -- jsdom にはないメソッド
    delete document.documentElement.requestFullscreen;
    // @ts-expect-error -- jsdom にはないメソッド
    delete document.exitFullscreen;
  });

  it('enters and leaves fullscreen, following the browser state', async () => {
    const { result } = renderHook(() => useFullscreen());
    expect(result.current.isFullscreen).toBe(false);
    expect(result.current.isSupported).toBe(true);

    await act(async () => result.current.toggle());
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    expect(result.current.isFullscreen).toBe(true);

    await act(async () => result.current.toggle());
    expect(document.exitFullscreen).toHaveBeenCalled();
    expect(result.current.isFullscreen).toBe(false);
  });

  it('notices when fullscreen is left another way, such as with Esc', () => {
    fullscreenElement = document.documentElement;
    const { result } = renderHook(() => useFullscreen());
    expect(result.current.isFullscreen).toBe(true);

    act(() => {
      fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(result.current.isFullscreen).toBe(false);
  });

  it('carries on when the browser refuses fullscreen', async () => {
    vi.mocked(document.documentElement.requestFullscreen).mockRejectedValueOnce(new Error('denied'));
    const { result } = renderHook(() => useFullscreen());
    await act(async () => result.current.toggle());
    expect(result.current.isFullscreen).toBe(false);
  });
});
