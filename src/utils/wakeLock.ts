import { useEffect } from 'react';

// 投影中に画面が暗くなったりスリープしたりしないよう、表示している間は Wake Lock を取る。
// Wake Lock はタブが隠れると自動で外れるため、再び表示されたときに取り直す。
// 使えないブラウザや、取得を断られたとき(省電力モードなど)は何もしない。
export function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) {
      return;
    }
    let sentinel: WakeLockSentinel | null = null;
    let isDisposed = false;
    let isAcquiring = false;

    const acquire = async () => {
      if (document.hidden || isAcquiring || (sentinel && !sentinel.released)) {
        return;
      }
      isAcquiring = true;
      try {
        const acquired = await navigator.wakeLock.request('screen');
        if (isDisposed) {
          await acquired.release();
          return;
        }
        sentinel = acquired;
      } catch {
        // 取れなくてもスライドの表示には影響しないので、そのまま続ける
      } finally {
        isAcquiring = false;
      }
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      isDisposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void sentinel?.release().catch(() => {});
    };
  }, []);
}
