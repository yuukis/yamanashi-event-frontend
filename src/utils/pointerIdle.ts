import { useEffect, useState } from 'react';

export const POINTER_IDLE_MS = 3000;

// マウスを動かしてから idleMs の間だけ false を返す。スライドの操作バーとカーソルを、
// 操作するときだけ見せて、投影中は隠すために使う。最初は隠しておく。
export function usePointerIdle(idleMs: number = POINTER_IDLE_MS): boolean {
  const [isIdle, setIsIdle] = useState(true);

  useEffect(() => {
    let timerId: number | undefined;
    const handleActivity = () => {
      setIsIdle(false);
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => setIsIdle(true), idleMs);
    };
    window.addEventListener('pointermove', handleActivity);
    window.addEventListener('pointerdown', handleActivity);
    return () => {
      window.removeEventListener('pointermove', handleActivity);
      window.removeEventListener('pointerdown', handleActivity);
      window.clearTimeout(timerId);
    };
  }, [idleMs]);

  return isIdle;
}
