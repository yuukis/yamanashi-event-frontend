import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { useSwipeDownToClose } from './useSwipeDownToClose';

function Sheet({ onClose, isOpen = true }: { onClose: () => void; isOpen?: boolean }) {
  const ref = useSwipeDownToClose(isOpen, onClose);
  return (
    // 本物のパネルと同じく portal の中に置く
    <div className={'chakra-portal'}>
    <div>
      <div ref={ref} data-testid={'panel'}>
        <div data-testid={'header'}>header</div>
        <div data-testid={'body'}>
          <div data-testid={'text'}>body</div>
          <div role={'menu'}><div data-testid={'menuitem'}>item</div></div>
        </div>
      </div>
    </div>
    </div>
  );
}

const at = (y: number, x = 100) => ({ touches: [{ identifier: 0, clientX: x, clientY: y }], changedTouches: [{ identifier: 0, clientX: x, clientY: y }] });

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
    expect(screen.getByTestId('panel').style.translate).toBe('0px 60px');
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
    expect(screen.getByTestId('panel').style.translate).toBe('');

    drag(screen.getByTestId('header'), [[100], [110], [400]], 'touchCancel');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('snaps back when a second finger touches mid-drag', () => {
    const onClose = vi.fn();
    render(<Sheet onClose={onClose} />);
    const header = screen.getByTestId('header');

    fireEvent.touchStart(header, at(100));
    fireEvent.touchMove(header, at(110));
    fireEvent.touchMove(header, at(190));
    expect(screen.getByTestId('panel').style.translate).toBe('0px 80px');
    fireEvent.touchStart(header, { touches: [{ identifier: 0, clientX: 100, clientY: 190 }, { identifier: 1, clientX: 200, clientY: 300 }] });
    fireEvent.touchEnd(header, at(190));

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('panel').style.translate).toBe('');
  });

  it('follows only the finger that started the drag', () => {
    const onClose = vi.fn();
    render(<Sheet onClose={onClose} />);
    const header = screen.getByTestId('header');

    fireEvent.touchStart(header, at(100));
    fireEvent.touchMove(header, at(110));
    fireEvent.touchMove(header, at(150));
    // 背景に触れた2本目の指が先に並んでも、なぞり始めた指の位置で動かす
    const other = { identifier: 1, clientX: 50, clientY: 600 };
    fireEvent.touchMove(header, { touches: [other, { identifier: 0, clientX: 100, clientY: 160 }] });
    expect(screen.getByTestId('panel').style.translate).toBe('0px 50px');
    // 2本目の指が離れただけでは、閉じも戻りもしない
    fireEvent.touchEnd(header, { touches: [{ identifier: 0, clientX: 100, clientY: 160 }], changedTouches: [other] });
    expect(screen.getByTestId('panel').style.translate).toBe('0px 50px');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not cancel the first small moves, so an upward scroll still works', () => {
    render(<Sheet onClose={vi.fn()} />);
    const text = screen.getByTestId('text');

    fireEvent.touchStart(text, at(100));
    expect(fireEvent.touchMove(text, at(101))).toBe(true);
    expect(fireEvent.touchMove(text, at(60))).toBe(true);
  });

  describe('flick', () => {
    let clock = 0;
    const tick = (ms: number) => { clock += ms; };
    const header = () => screen.getByTestId('header');

    beforeEach(() => {
      clock = 0;
      vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => clock);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
    });

    it('closes on a quick downward flick at release, even after a slow start', () => {
      const onClose = vi.fn();
      render(<Sheet onClose={onClose} />);

      fireEvent.touchStart(header(), at(100));
      tick(16); fireEvent.touchMove(header(), at(101));
      tick(500); fireEvent.touchMove(header(), at(110));
      tick(16); fireEvent.touchMove(header(), at(140));
      tick(5); fireEvent.touchEnd(header(), at(140));

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on a quick flick even when the last move arrives tiny', () => {
      const onClose = vi.fn();
      render(<Sheet onClose={onClose} />);

      fireEvent.touchStart(header(), at(100));
      tick(16); fireEvent.touchMove(header(), at(110));
      tick(16); fireEvent.touchMove(header(), at(150));
      tick(8); fireEvent.touchMove(header(), at(151));
      tick(4); fireEvent.touchEnd(header(), at(151));

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not close when pulled back up, or held still, before release', () => {
      const onClose = vi.fn();
      render(<Sheet onClose={onClose} />);

      fireEvent.touchStart(header(), at(100));
      tick(15); fireEvent.touchMove(header(), at(110));
      tick(15); fireEvent.touchMove(header(), at(150));
      tick(15); fireEvent.touchMove(header(), at(140));
      tick(5); fireEvent.touchEnd(header(), at(140));

      fireEvent.touchStart(header(), at(100));
      tick(15); fireEvent.touchMove(header(), at(110));
      tick(15); fireEvent.touchMove(header(), at(160));
      tick(300); fireEvent.touchEnd(header(), at(160));

      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it('opens at its place when reopened during the closing animation', () => {
    const onClose = vi.fn();
    const { rerender } = render(<Sheet onClose={onClose} />);
    drag(screen.getByTestId('header'), [[100], [110], [400]]);
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByTestId('panel').style.translate).not.toBe('');

    rerender(<Sheet onClose={onClose} isOpen={false} />);
    rerender(<Sheet onClose={onClose} isOpen />);

    expect(screen.getByTestId('panel').style.translate).toBe('');
  });

  it('leaves upward, sideways, on-menu and mid-scroll drags alone', () => {
    const onClose = vi.fn();
    render(<Sheet onClose={onClose} />);
    const body = screen.getByTestId('body');

    drag(body, [[300], [290], [100]]);
    drag(body, [[100, 100], [110, 150], [300, 150]]);
    drag(screen.getByTestId('menuitem'), [[100], [110], [400]]);
    body.scrollTop = 50;
    drag(screen.getByTestId('text'), [[100], [110], [400]]);
    // 端数が残っただけなら、一番上と見なす
    body.scrollTop = 0.33;
    expect(onClose).not.toHaveBeenCalled();
    drag(screen.getByTestId('text'), [[100], [110], [400]]);
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();
    screen.getByTestId('panel').style.translate = '';
    body.scrollTop = 50;
    drag(screen.getByTestId('text'), [[100], [110], [400]]);

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('panel').style.translate).toBe('');
  });
});
