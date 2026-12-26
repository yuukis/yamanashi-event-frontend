import { useEffect, useState } from 'react';

// 指がこれだけ動くまでは、縦になぞるのか横になぞるのか決めない
const DIRECTION_SLOP = 8;
// ここまで下げて離したら閉じる(パネルが低いときは高さの 1/4)
const CLOSE_DISTANCE = 120;
// 短くても、これより速く払い下げたら閉じる(px/ms)
const CLOSE_VELOCITY = 0.5;
const FLICK_MIN_DISTANCE = 24;
// 払ったかどうかは、離す直前のこの時間の速さで見る(ms)。iOS は離す直前の動きが
// ごく小さく届くことがあり、最後の1回だけで測ると速く払っても遅く見える
const VELOCITY_WINDOW = 100;
const SNAP_BACK_MS = 200;
// パネルの中に開くメニュー。ここでなぞったときはパネルを動かさない。
// .chakra-portal は入れない。パネル自体が portal の中にあり、どこでも動かなくなる
const IGNORE_SELECTOR = '[role="menu"]';

// 離す直前の下向きの速さ(px/ms)。止まってから離したときや、最後に上へ戻していたときは 0
function releaseVelocity(samples: Array<{ y: number; t: number }>, endTime: number): number {
  const recent = samples.filter((p) => endTime - p.t <= VELOCITY_WINDOW);
  if (recent.length < 2) {
    return 0;
  }
  const moves = recent.slice(1).map((p, i) => p.y - recent[i].y).filter((d) => d !== 0);
  if (moves.length === 0 || moves[moves.length - 1] < 0) {
    return 0;
  }
  const first = recent[0];
  const last = recent[recent.length - 1];
  return last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
}

function findTouch(list: TouchList, id: number): Touch | undefined {
  return Array.from(list).find((t) => t.identifier === id);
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
// 動かすのは CSS の translate。パネルの transform は Chakra(framer-motion)が開け閉めの動きに
// 使っており、そこを書き換えると閉じる動きが元の位置から始まってしまう。外側の入れ物を動かすと、
// position: fixed のパネルの基準が画面から入れ物に変わり、iOS ではツールバーの分だけずれる。
export function useSwipeDownToClose(isOpen: boolean, onClose: () => void) {
  const [panel, setPanel] = useState<HTMLElement | null>(null);

  useEffect(() => {
    // 閉じる動きの途中で開き直すと、Chakra は同じ入れ物を使い回す。下げた位置のまま開かないよう戻す
    if (isOpen && panel) {
      panel.style.transition = '';
      panel.style.translate = '';
    }
  }, [panel, isOpen]);

  useEffect(() => {
    if (!panel) {
      return;
    }

    // なぞり始めた指。ほかの指(暗くした背景に触れた指など)の動きでは動かさない
    let touchId = -1;
    let startX = 0;
    let startY = 0;
    // 離す直前の指の速さ(下向きが正、px/ms)。払い下げたかどうかに使う
    let samples: Array<{ y: number; t: number }> = [];
    let state: 'idle' | 'pending' | 'dragging' = 'idle';
    let offset = 0;
    let snapTimer: number | undefined;

    const setOffset = (y: number, animate: boolean) => {
      offset = y;
      panel.style.transition = animate ? `translate ${SNAP_BACK_MS}ms ease-out` : '';
      panel.style.translate = y > 0 ? `0px ${y}px` : '';
    };

    const snapBack = () => {
      setOffset(0, true);
      snapTimer = window.setTimeout(() => { panel.style.transition = ''; }, SNAP_BACK_MS);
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
      samples = [];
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
        // 向きが決まるまでは止めない。最初の動きを止めると、そのあと上へなぞっても
        // ブラウザはスクロールしなくなる
        if (Math.abs(dx) < DIRECTION_SLOP && Math.abs(dy) < DIRECTION_SLOP) {
          return;
        }
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
          // 上や横へのなぞりは、スクロールなどに任せる
          state = 'idle';
          return;
        }
        state = 'dragging';
        // 動き出したところを起点にして、パネルが跳ねないようにする
        startY = touch.clientY;
      }
      samples.push({ y: touch.clientY, t: e.timeStamp });
      // 中身が引っぱられて伸びる動き(iOS)の代わりに、パネルを下げる
      e.preventDefault();
      setOffset(Math.max(0, touch.clientY - startY), false);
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
      const isFlick = offset > FLICK_MIN_DISTANCE && releaseVelocity(samples, e.timeStamp) > CLOSE_VELOCITY;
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
