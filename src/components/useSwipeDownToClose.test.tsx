import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { useSwipeDownToClose } from './useSwipeDownToClose';

function Sheet({ onClose }: { onClose: () => void }) {
  const ref = useSwipeDownToClose(onClose, '[data-scroll]');
  return (
    <div data-testid={'mover'}>
      <div ref={ref}>
        <div data-testid={'header'}>header</div>
        <div data-scroll data-testid={'body'}>body</div>
      </div>
    </div>
  );
}

const at = (y: number, x = 100) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });

function drag(el: Element, path: Array<[number, number?]>, end: 'touchEnd' | 'touchCancel' = 'touchEnd') {
  const [y0, x0] = path[0];
  fireEvent.touchStart(el, at(y0, x0));
  for (const [y, x] of path.slice(1)) {
    fireEvent.touchMove(el, at(y, x));
  }
  const [yl, xl] = path[path.length - 1];
  fireEvent[end](el, at(yl, xl));
}

describe('useSwipeDownToClose', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes when dragged far enough down, following the finger', () => {
    const onClose = vi.fn();
    render(<Sheet onClose={onClose} />);

    fireEvent.touchStart(screen.getByTestId('body'), at(100));
    fireEvent.touchMove(screen.getByTestId('body'), at(110));
    fireEvent.touchMove(screen.getByTestId('body'), at(170));
    expect(screen.getByTestId('mover').style.transform).toBe('translateY(60px)');
    fireEvent.touchMove(screen.getByTestId('body'), at(260));
    fireEvent.touchEnd(screen.getByTestId('body'), at(260));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('snaps back when released early or cancelled', () => {
    const onClose = vi.fn();
    render(<Sheet onClose={onClose} />);

    // jsdom は高さが 0 なので、ふつうのパネルの高さにしておく
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
    // 払い下げと見なされない短さで離す
    drag(screen.getByTestId('header'), [[100], [110], [120]]);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('mover').style.transform).toBe('');

    drag(screen.getByTestId('header'), [[100], [110], [400]], 'touchCancel');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves upward, sideways and mid-scroll drags alone', () => {
    const onClose = vi.fn();
    render(<Sheet onClose={onClose} />);
    const body = screen.getByTestId('body');

    drag(body, [[300], [290], [100]]);
    drag(body, [[100, 100], [110, 150], [300, 150]]);
    body.scrollTop = 50;
    drag(body, [[100], [110], [400]]);

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('mover').style.transform).toBe('');
  });
});
