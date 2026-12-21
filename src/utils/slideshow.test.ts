import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useSlideshow } from './slideshow';

const INTERVAL = 10000;

// 次のタイマーはスライドが切り替わった後のエフェクトで仕掛けるので、1 枚ずつ進める。
function advanceSlides(count: number) {
  for (let i = 0; i < count; i += 1) {
    act(() => vi.advanceTimersByTime(INTERVAL));
  }
}

describe('useSlideshow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('advances every interval and loops back to the first slide', () => {
    const { result } = renderHook(() => useSlideshow(['a', 'b', 'c'], INTERVAL));
    expect(result.current.slide).toBe('a');

    act(() => vi.advanceTimersByTime(INTERVAL - 1));
    expect(result.current.slide).toBe('a');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.slide).toBe('b');
    advanceSlides(2);
    expect(result.current.slide).toBe('a');
    expect(result.current.cycle).toBe(1);
  });

  it('stops advancing while paused', () => {
    const { result } = renderHook(() => useSlideshow(['a', 'b'], INTERVAL));
    act(() => result.current.togglePause());
    advanceSlides(5);
    expect(result.current.slide).toBe('a');
    expect(result.current.isPaused).toBe(true);

    act(() => result.current.togglePause());
    act(() => vi.advanceTimersByTime(INTERVAL));
    expect(result.current.slide).toBe('b');
  });

  it('pause only stops, and leaves a stopped slideshow stopped', () => {
    const { result } = renderHook(() => useSlideshow(['a', 'b'], INTERVAL));
    act(() => result.current.pause());
    act(() => result.current.pause());
    advanceSlides(3);
    expect(result.current.isPaused).toBe(true);
    expect(result.current.slide).toBe('a');
  });

  it('moves by hand and restarts the countdown from there', () => {
    const { result } = renderHook(() => useSlideshow(['a', 'b', 'c'], INTERVAL));
    act(() => vi.advanceTimersByTime(INTERVAL - 1000));
    act(() => result.current.next());
    expect(result.current.slide).toBe('b');

    act(() => vi.advanceTimersByTime(INTERVAL - 1));
    expect(result.current.slide).toBe('b');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.slide).toBe('c');
  });

  it('goes back from the first slide to the last one', () => {
    const { result } = renderHook(() => useSlideshow(['a', 'b', 'c'], INTERVAL));
    act(() => result.current.prev());
    expect(result.current.slide).toBe('c');
  });

  it('shows the first slides as soon as they arrive', () => {
    const { result, rerender } = renderHook(({ slides }) => useSlideshow(slides, INTERVAL), {
      initialProps: { slides: [] as string[] },
    });
    expect(result.current.slide).toBeUndefined();

    rerender({ slides: ['a', 'b'] });
    expect(result.current.slide).toBe('a');
  });

  it('keeps the current slides until the loop returns to the start, then switches', () => {
    const { result, rerender } = renderHook(({ slides }) => useSlideshow(slides, INTERVAL), {
      initialProps: { slides: ['a', 'b', 'c'] },
    });
    act(() => vi.advanceTimersByTime(INTERVAL));
    expect(result.current.slide).toBe('b');

    rerender({ slides: ['x', 'y'] });
    expect(result.current.slides).toEqual(['a', 'b', 'c']);
    expect(result.current.slide).toBe('b');

    act(() => vi.advanceTimersByTime(INTERVAL));
    expect(result.current.slide).toBe('c');
    act(() => vi.advanceTimersByTime(INTERVAL));
    expect(result.current.slides).toEqual(['x', 'y']);
    expect(result.current.slide).toBe('x');
  });

  it('uses only the latest slides when several arrive within one loop', () => {
    const { result, rerender } = renderHook(({ slides }) => useSlideshow(slides, INTERVAL), {
      initialProps: { slides: ['a', 'b'] },
    });
    rerender({ slides: ['x'] });
    rerender({ slides: ['y', 'z'] });
    advanceSlides(2);
    expect(result.current.slides).toEqual(['y', 'z']);
  });
});
