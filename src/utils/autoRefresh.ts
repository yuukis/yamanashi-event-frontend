import { useEffect, useRef } from 'react';
import { subscribeNow } from './nowTicker';

export const AUTO_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

// ページを開いたままでも新しいイベントが表示されるよう、一定時間ごとに refresh を呼ぶ。
// 非表示の間は呼ばず、再び表示されたとき(nowTicker がすぐ通知する)に時間が過ぎていれば呼ぶ。
// refresh が失敗(reject)したときは、次の通知(1分後)でやり直す。スリープからの復帰直後など、
// 通信がまだつながっていない間の失敗で、古い内容が長く残らないようにするため。
export function useAutoRefresh(refresh: () => Promise<unknown>) {
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    let lastRefreshedAt = Date.now();
    let isRefreshing = false;

    return subscribeNow(() => {
      const startedAt = Date.now();
      if (document.hidden || isRefreshing || startedAt - lastRefreshedAt < AUTO_REFRESH_INTERVAL_MS) {
        return;
      }
      isRefreshing = true;
      refreshRef.current()
        .then(() => {
          lastRefreshedAt = startedAt;
        })
        .catch(() => {})
        .finally(() => {
          isRefreshing = false;
        });
    });
  }, []);
}
