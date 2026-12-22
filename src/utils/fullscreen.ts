import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

function subscribe(listener: () => void): () => void {
  document.addEventListener('fullscreenchange', listener);
  return () => document.removeEventListener('fullscreenchange', listener);
}

function getIsFullscreen(): boolean {
  return document.fullscreenElement !== null && document.fullscreenElement !== undefined;
}

// 新しいタブでリンクを開くと、このタブはすぐ裏に回る。これを過ぎても裏に回らなければ
// (中クリックで裏にタブが開いたときなど)、リンクを開いたことは忘れる。
export const LINK_TAB_SWITCH_WINDOW_MS = 3000;

export function isFullscreenSupported(): boolean {
  return typeof document.documentElement.requestFullscreen === 'function';
}

export type Fullscreen = {
  isFullscreen: boolean;
  isSupported: boolean;
  toggle: () => void;
  // 新しいタブでリンクを開く直前に呼ぶ。全画面なら、そのあとこのタブが裏に回ったときに
  // 全画面を戻すことにする(ほかのタブへ移ると、ブラウザーが全画面を外すため)。
  rememberToRestore: () => void;
  // 覚えていれば、全画面に戻して忘れる。ブラウザーは操作の直後でないと全画面にさせないので、
  // キーやボタン、タップの処理の中から呼ぶ(時間による自動送りからは戻せない)。
  restoreIfRemembered: () => void;
};

// Esc やブラウザのメニューで全画面を抜けたときも、表示が合うように fullscreenchange で追う。
export function useFullscreen(): Fullscreen {
  const isFullscreen = useSyncExternalStore(subscribe, getIsFullscreen);
  // 全画面のままリンクを開いた時刻(このあとすぐタブが裏に回るかもしれない)
  const linkOpenedAtRef = useRef<number | null>(null);
  // そのあと実際にタブが裏に回った。中クリックで裏にタブが開いたときや、タブを移らないリンクでは
  // 全画面が外れないので、戻すのはタブが裏に回ったときだけにする(後で自分で Esc を押して抜けたのに、
  // 次の操作で勝手に全画面に戻らないように)。
  const shouldRestoreRef = useRef(false);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        // リンクを開いてすぐ裏に回ったときだけ。ずっと後に画面ロックなどで裏に回ったときは戻さない
        // (その間に自分で Esc を押して抜けていたかもしれないため)。
        const openedAt = linkOpenedAtRef.current;
        if (openedAt !== null && Date.now() - openedAt <= LINK_TAB_SWITCH_WINDOW_MS) {
          shouldRestoreRef.current = true;
        }
        linkOpenedAtRef.current = null;
      } else if (getIsFullscreen()) {
        // 表に戻ってもまだ全画面なら、戻す必要はない
        shouldRestoreRef.current = false;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const forget = () => {
    linkOpenedAtRef.current = null;
    shouldRestoreRef.current = false;
  };
  const toggle = useCallback(() => {
    forget();
    // 全画面への切り替えは、ブラウザに断られても(iframe 内など)スライドはそのまま続ける。
    if (getIsFullscreen()) {
      void document.exitFullscreen().catch(() => {});
    } else if (isFullscreenSupported()) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);
  const rememberToRestore = useCallback(() => {
    // 上書きはしない。1 つ目のリンクで全画面が外れた後、再開する前に 2 つ目のリンクを開いても戻せるように。
    if (getIsFullscreen()) {
      linkOpenedAtRef.current = Date.now();
    }
  }, []);
  const restoreIfRemembered = useCallback(() => {
    // 戻すかどうかにかかわらず、最初の操作で忘れる(残すと、後で自分で抜けたときにも戻してしまう)。
    const shouldRestore = shouldRestoreRef.current;
    forget();
    if (shouldRestore && !getIsFullscreen() && isFullscreenSupported()) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);
  return { isFullscreen, isSupported: isFullscreenSupported(), toggle, rememberToRestore, restoreIfRemembered };
}
