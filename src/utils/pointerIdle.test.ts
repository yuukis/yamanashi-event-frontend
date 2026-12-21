import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, renderHook } from '@testing-library/react';
import { POINTER_IDLE_MS, usePointerIdle } from './pointerIdle';

describe('usePointerIdle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts idle, wakes up on pointer movement and goes idle again after a while', () => {
    const { result } = renderHook(() => usePointerIdle());
    expect(result.current).toBe(true);

    act(() => {
      fireEvent.pointerMove(window);
    });
    expect(result.current).toBe(false);

    act(() => vi.advanceTimersByTime(POINTER_IDLE_MS - 1));
    expect(result.current).toBe(false);
    act(() => {
      fireEvent.pointerMove(window);
    });
    act(() => vi.advanceTimersByTime(POINTER_IDLE_MS - 1));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });
});
