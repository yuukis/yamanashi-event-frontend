import { describe, it, expect, vi, afterEach } from 'vitest';
import { EVENT_MARKED_EVENT, notifyEventMarked, wasEventMarkedJustNow } from './markFeedback';

describe('星を付けた瞬間の手応え', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('星ピルに知らせ、振動できる端末では短く1回振動する', () => {
    const listener = vi.fn();
    const vibrate = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    window.addEventListener(EVENT_MARKED_EVENT, listener);

    notifyEventMarked();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate.mock.calls[0][0]).toBeLessThanOrEqual(20);
    window.removeEventListener(EVENT_MARKED_EVENT, listener);
  });

  it('振動できない端末でも止まらない', () => {
    expect(navigator.vibrate).toBeUndefined();
    expect(() => notifyEventMarked()).not.toThrow();
  });

  it('付けた直後だけ「今付けた」とみなす(現れた星ピルを弾ませるかの判断)', () => {
    vi.useFakeTimers();
    notifyEventMarked();
    expect(wasEventMarkedJustNow()).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(wasEventMarkedJustNow()).toBe(false);
  });
});
