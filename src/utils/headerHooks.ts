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

// 上に固定する列(position: sticky)の、止める位置を返す。列が画面に収まるときは top に止める。
// 画面より長いときは、上に止めると下端が本文の終わりまで見えないので、下端が見えるところまで
// 流してから止める。画面の高さは CSS の 100vh に任せ、ここでは列の高さだけを測る。
export function useStickyColumnTop<T extends HTMLElement>(top: string) {
  const [height, setHeight] = useState(0);
  const observerRef = useRef<ResizeObserver>();

  const ref = useCallback((el: T | null) => {
    observerRef.current?.disconnect();
    observerRef.current = undefined;

    if (!el) {
      return;
    }

    const update = () => setHeight(el.offsetHeight);
    update();
    // 「もっと見る」や画像の読み込みで列の高さが変わったときにも測り直す
    observerRef.current = new ResizeObserver(update);
    observerRef.current.observe(el);
  }, []);

  return { ref, top: `min(${top}, calc(100vh - ${height}px - 1rem))` };
}
