import { useEffect, useState } from 'react';

// 指がこれだけ動くまでは、縦になぞるのか横になぞるのか決めない
const DIRECTION_SLOP = 8;
// ここまで下げて離したら閉じる(パネルが低いときは高さの 1/4)
const CLOSE_DISTANCE = 120;
// 短くても、これより速く払い下げたら閉じる(px/ms)
const CLOSE_VELOCITY = 0.5;
const FLICK_MIN_DISTANCE = 24;
const SNAP_BACK_MS = 200;
// パネルの中に開くメニュー。ここでなぞったときはパネルを動かさない
const IGNORE_SELECTOR = '[role="menu"], .chakra-portal';

// 押した場所からパネルまでの間に、スクロールして下がっている部分があるか
function hasScrolledAncestor(target: Element | null, panel: HTMLElement): boolean {
  for (let el = target; el && el !== panel; el = el.parentElement) {
    if (el.scrollTop > 0) {
      return true;
    }
  }
  return false;
}

// 下から出るパネルを、指で下へなぞって閉じられるようにする。
// パネルは指について下がり、離したときに十分下げていれば閉じ、足りなければ元へ戻る。
// 中身をスクロールしているときは、いちばん上に戻っているときだけ閉じる動きにする。
//
// 動かすのはパネルの外側の入れ物。パネル自体は Chakra(framer-motion)が開け閉めの動きに
// 使っており、そこを動かすと閉じる動きが元の位置から始まってしまう。
export function useSwipeDownToClose(onClose: () => void) {
  const [panel, setPanel] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const mover = panel?.parentElement;
    if (!panel || !mover) {
      return;
    }

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let state: 'idle' | 'pending' | 'dragging' = 'idle';
    let offset = 0;
    let snapTimer: number | undefined;

    const setOffset = (y: number, animate: boolean) => {
      offset = y;
      mover.style.transition = animate ? `transform ${SNAP_BACK_MS}ms ease-out` : '';
      mover.style.transform = y > 0 ? `translateY(${y}px)` : '';
    };

    const snapBack = () => {
      setOffset(0, true);
      snapTimer = window.setTimeout(() => { mover.style.transition = ''; }, SNAP_BACK_MS);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        // 下げている途中に2本目の指が触れたら、下げたままにせず元へ戻す
        if (state === 'dragging') {
          snapBack();
        }
        state = 'idle';
        return;
      }
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(IGNORE_SELECTOR)) {
        // 開いているメニューの上では、パネルを動かさない
        state = 'idle';
        return;
      }
      if (hasScrolledAncestor(target, panel)) {
        // 中身を読んでいる途中。ふつうにスクロールさせる
        state = 'idle';
        return;
      }
      window.clearTimeout(snapTimer);
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = e.timeStamp;
      state = 'pending';
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (state === 'idle') {
        return;
      }
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (state === 'pending') {
        const isDownward = dy > 0 && dy >= Math.abs(dx);
        if (!e.cancelable) {
          // ブラウザがすでにスクロールを始めていて止められない。二重に動かないよう任せる
          state = 'idle';
          return;
        }
        if (Math.abs(dx) < DIRECTION_SLOP && Math.abs(dy) < DIRECTION_SLOP) {
          // 向きを決めるまでの間も、下向きなら止めておく。ここで止めないと、iOS は
          // 中身を引っぱって伸ばす動きを始めてしまい、そのあとでは止められない
          if (isDownward) {
            e.preventDefault();
          }
          return;
        }
        if (!isDownward) {
          // 上や横へのなぞりは、スクロールなどに任せる
          state = 'idle';
          return;
        }
        state = 'dragging';
        // 動き出したところを起点にして、パネルが跳ねないようにする
        startY = e.touches[0].clientY;
        startTime = e.timeStamp;
      }
      // 中身が引っぱられて伸びる動き(iOS)の代わりに、パネルを下げる
      e.preventDefault();
      setOffset(Math.max(0, e.touches[0].clientY - startY), false);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (state !== 'dragging') {
        state = 'idle';
        return;
      }
      state = 'idle';
      const elapsed = Math.max(1, e.timeStamp - startTime);
      const isFar = offset > Math.min(CLOSE_DISTANCE, panel.offsetHeight / 4);
      const isFlick = offset > FLICK_MIN_DISTANCE && offset / elapsed > CLOSE_VELOCITY;
      if (e.type === 'touchend' && (isFar || isFlick)) {
        // 下げた位置のまま、そこから閉じる動きにつなげる
        onClose();
        return;
      }
      snapBack();
    };

    panel.addEventListener('touchstart', handleTouchStart, { passive: true });
    panel.addEventListener('touchmove', handleTouchMove, { passive: false });
    panel.addEventListener('touchend', handleTouchEnd);
    panel.addEventListener('touchcancel', handleTouchEnd);
    return () => {
      window.clearTimeout(snapTimer);
      panel.removeEventListener('touchstart', handleTouchStart);
      panel.removeEventListener('touchmove', handleTouchMove);
      panel.removeEventListener('touchend', handleTouchEnd);
      panel.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [panel, onClose]);

  // パネル(DrawerContent)に渡す ref
  return setPanel;
}
