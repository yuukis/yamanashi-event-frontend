import { useCallback, useEffect, useRef, useState } from 'react';
import { setFixedHeaderBoundary } from './headerVisibility';

// ページ側で使うヘッダー周りのフック。Site.tsx に置くと、コンポーネント以外の
// export があるファイルになり Fast Refresh が効かなくなるため分けている。

// 固定ヘッダーの表示境界をマークする ref を返す。各ページの本文先頭に付ける。
export function useFixedHeaderBoundary<T extends HTMLElement>() {
  const boundaryRef = useRef<T>(null);

  useEffect(() => {
    setFixedHeaderBoundary(boundaryRef.current);
    return () => setFixedHeaderBoundary(null);
  }, []);

  return boundaryRef;
}

export function useIsHeadingStuck<T extends HTMLElement>() {
  const [isStuck, setIsStuck] = useState(false);
  const cleanupRef = useRef<() => void>();

  const ref = useCallback((el: T | null) => {
    cleanupRef.current?.();
    cleanupRef.current = undefined;

    if (!el) {
      return;
    }

    let rafId: number | null = null;
    const checkStuck = () => {
      rafId = null;
      setIsStuck(el.getBoundingClientRect().top <= 0);
    };
    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(checkStuck);
      }
    };

    checkStuck();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    cleanupRef.current = () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  useEffect(() => () => cleanupRef.current?.(), []);

  return { ref, isStuck };
}
