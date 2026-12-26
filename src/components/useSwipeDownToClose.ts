import { useEffect, useState } from 'react';

// ここまで下げて離したら閉じる(パネルが低いときは高さの 1/4)
const CLOSE_DISTANCE = 120;
// 短くても、これより速く払い下げたら閉じる(px/ms)
const CLOSE_VELOCITY = 0.5;
const FLICK_MIN_DISTANCE = 24;
// 離す直前にこれより長く止まっていたら、払ったとは見なさない(ms)
const FLICK_MAX_PAUSE = 100;
const SNAP_BACK_MS = 200;
// パネルの中に開くメニュー。ここでなぞったときはパネルを動かさない
const IGNORE_SELECTOR = '[role="menu"], .chakra-portal';

function findTouch(list: TouchList, id: number): Touch | undefined {
  return Array.from(list).find((t) => t.identifier === id);
}

// 押した場所からパネルまでの間で、いちばん近いスクロールできる部分
function findScroller(target: Element | null, panel: HTMLElement): HTMLElement | null {
  for (let el = target; el && el !== panel; el = el.parentElement) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
      return el;
    }
  }
  return null;
}

// 押した場所からパネルまでの間に、スクロールして下がっている部分があるか
function hasScrolledAncestor(target: Element | null, panel: HTMLElement): boolean {
  for (let el = target; el && el !== panel; el = el.parentElement) {
    // 一番上へ戻しても、画面の細かさによっては 0.33 などの端数が残る
    if (el.scrollTop > 1) {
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
export function useSwipeDownToClose(isOpen: boolean, onClose: () => void) {
  const [panel, setPanel] = useState<HTMLElement | null>(null);

  useEffect(() => {
    // 閉じる動きの途中で開き直すと、Chakra は同じ入れ物を使い回す。下げた位置のまま開かないよう戻す
    const mover = panel?.parentElement;
    if (isOpen && mover) {
      mover.style.transition = '';
      mover.style.transform = '';
    }
  }, [panel, isOpen]);

  useEffect(() => {
    const mover = panel?.parentElement;
    if (!panel || !mover) {
      return;
    }

    // なぞり始めた指。ほかの指(暗くした背景に触れた指など)の動きでは動かさない
    let touchId = -1;
    let startX = 0;
    let startY = 0;
    // 離す直前の指の速さ(下向きが正、px/ms)。払い下げたかどうかに使う
    let lastY = 0;
    let lastTime = 0;
    let velocity = 0;
    let scroller: HTMLElement | null = null;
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
      touchId = e.touches[0].identifier;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      lastY = startY;
      lastTime = e.timeStamp;
      velocity = 0;
      scroller = findScroller(target, panel);
      state = 'pending';
    };

    const handleTouchMove = (e: TouchEvent) => {
      const touch = state === 'idle' ? undefined : findTouch(e.touches, touchId);
      if (!touch) {
        return;
      }
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (state === 'pending') {
        if (dx === 0 && dy === 0) {
          return;
        }
        // iOS は最初の動きを止めたかどうかで、このなぞりをスクロールにするか決めてしまい、
        // あとからは止められない。そのため最初の動きで決める。
        // 上へは読み進めるふつうのスクロールなので、慣性の付くブラウザに任せる。それ以外
        // (指がわずかに横へぶれただけのときも)はこちらで受け持つ。パネルに横のスクロールはない
        if (dy < 0 || !e.cancelable) {
          state = 'idle';
          return;
        }
        state = 'dragging';
      }
      const elapsed = e.timeStamp - lastTime;
      if (elapsed > 0) {
        velocity = (touch.clientY - lastY) / elapsed;
        lastY = touch.clientY;
        lastTime = e.timeStamp;
      }
      // 中身が引っぱられて伸びる動き(iOS)の代わりに、パネルを下げる
      e.preventDefault();
      setOffset(Math.max(0, dy), false);
      if (scroller) {
        // 下げ始めてから指が起点より上へ戻ったら、ブラウザの代わりに中身をスクロールする
        // (触れた瞬間に下へぶれてから上へなぞったときも、読み進められるように)
        scroller.scrollTop = Math.max(0, -dy);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (state === 'idle' || !findTouch(e.changedTouches, touchId)) {
        // ほかの指が離れただけ
        return;
      }
      if (state !== 'dragging') {
        state = 'idle';
        return;
      }
      state = 'idle';
      const isFar = offset > Math.min(CLOSE_DISTANCE, panel.offsetHeight / 4);
      // 下げてから戻しかけて離したときは閉じない。離す直前に下へ速く動いていたときだけ
      const isFlick = offset > FLICK_MIN_DISTANCE && velocity > CLOSE_VELOCITY && e.timeStamp - lastTime < FLICK_MAX_PAUSE;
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
