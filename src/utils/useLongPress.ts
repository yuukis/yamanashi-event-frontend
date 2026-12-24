import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent, PointerEvent, TouchEvent } from 'react';

const LONG_PRESS_MS = 500;
// 指のぶれとみなす範囲。これより動いたら、スクロールなどの別の操作とみなす
const MOVE_TOLERANCE = 10;

// 指での長押しだけを見る。マウスの長押しや右クリックは、ブラウザの動きのままにする。
export function useLongPress(onLongPress: () => void, onPress: () => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef({ x: 0, y: 0 });
  const isTouchRef = useRef(false);
  const isLongPressedRef = useRef(false);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);
  useEffect(() => cancel, [cancel]);

  const fire = () => {
    cancel();
    isLongPressedRef.current = true;
    onLongPress();
  };

  return {
    onPointerDown: (e: PointerEvent) => {
      cancel();
      isTouchRef.current = e.pointerType === 'touch';
      isLongPressedRef.current = false;
      // 2本目の指は拡大などの操作なので、長押しにしない
      if (isTouchRef.current && e.isPrimary) {
        startRef.current = { x: e.clientX, y: e.clientY };
        timerRef.current = setTimeout(fire, LONG_PRESS_MS);
      }
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - startRef.current.x, e.clientY - startRef.current.y) > MOVE_TOLERANCE) {
        cancel();
      }
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // 長押しのあと指を離すと、クリックは指の下に出てきたメニューに届き、閉じたり項目が
    // 押されたりする。クリックそのものを起こさない
    onTouchEnd: (e: TouchEvent) => {
      if (isLongPressedRef.current && e.cancelable) {
        e.preventDefault();
      }
    },
    // Android は長押しをこの合図で知らせる。ブラウザのメニューを重ねず、待たずに開く
    onContextMenu: (e: MouseEvent) => {
      if (isTouchRef.current) {
        e.preventDefault();
        if (timerRef.current !== null) {
          fire();
        }
      }
    },
    onClick: (e: MouseEvent) => {
      // 長押しのあと指を離したときのクリックでは、押したことにしない。キーボードの操作(detail 0)は通す
      const isAfterLongPress = isLongPressedRef.current && e.detail !== 0;
      isLongPressedRef.current = false;
      if (!isAfterLongPress) {
        onPress();
      }
    },
  };
}
