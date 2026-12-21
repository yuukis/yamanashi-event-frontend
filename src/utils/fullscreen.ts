import { useCallback, useSyncExternalStore } from 'react';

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

// Esc やブラウザのメニューで全画面を抜けたときも、表示が合うように fullscreenchange で追う。
export function useFullscreen(): { isFullscreen: boolean; isSupported: boolean; toggle: () => void } {
  const isFullscreen = useSyncExternalStore(subscribe, getIsFullscreen);
  const toggle = useCallback(() => {
    // 全画面への切り替えは、ブラウザに断られても(iframe 内など)スライドはそのまま続ける。
    if (getIsFullscreen()) {
      void document.exitFullscreen().catch(() => {});
    } else if (isFullscreenSupported()) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);
  return { isFullscreen, isSupported: isFullscreenSupported(), toggle };
}
