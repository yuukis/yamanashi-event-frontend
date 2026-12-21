import { useCallback, useRef, useSyncExternalStore } from 'react';

function subscribe(listener: () => void): () => void {
  document.addEventListener('fullscreenchange', listener);
  return () => document.removeEventListener('fullscreenchange', listener);
}

function getIsFullscreen(): boolean {
  return document.fullscreenElement !== null && document.fullscreenElement !== undefined;
}

export function isFullscreenSupported(): boolean {
  return typeof document.documentElement.requestFullscreen === 'function';
}

export type Fullscreen = {
  isFullscreen: boolean;
  isSupported: boolean;
  toggle: () => void;
  // 新しいタブでリンクを開く直前に呼ぶ。全画面なら、あとで戻すことを覚えておく
  // (ほかのタブへ移ると、ブラウザーが全画面を外すため)。
  rememberToRestore: () => void;
  // 覚えていれば、全画面に戻して忘れる。ブラウザーは操作の直後でないと全画面にさせないので、
  // キーやボタン、タップの処理の中から呼ぶ(時間による自動送りからは戻せない)。
  restoreIfRemembered: () => void;
};

// Esc やブラウザのメニューで全画面を抜けたときも、表示が合うように fullscreenchange で追う。
export function useFullscreen(): Fullscreen {
  const isFullscreen = useSyncExternalStore(subscribe, getIsFullscreen);
  const shouldRestoreRef = useRef(false);
  const toggle = useCallback(() => {
    shouldRestoreRef.current = false;
    // 全画面への切り替えは、ブラウザに断られても(iframe 内など)スライドはそのまま続ける。
    if (getIsFullscreen()) {
      void document.exitFullscreen().catch(() => {});
    } else if (isFullscreenSupported()) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);
  const rememberToRestore = useCallback(() => {
    shouldRestoreRef.current = getIsFullscreen();
  }, []);
  const restoreIfRemembered = useCallback(() => {
    if (!shouldRestoreRef.current) {
      return;
    }
    // 中クリックなどで裏にタブが開いたときは、全画面のままのことがある。そのときは忘れるだけ。
    shouldRestoreRef.current = false;
    if (!getIsFullscreen() && isFullscreenSupported()) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);
  return { isFullscreen, isSupported: isFullscreenSupported(), toggle, rememberToRestore, restoreIfRemembered };
}
