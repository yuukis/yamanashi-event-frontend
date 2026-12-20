import { useEffect, useRef } from 'react';
import { subscribeNow } from './nowTicker';

export const AUTO_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

// ページを開いたままでも新しいイベントが表示されるよう、一定時間ごとに refresh を呼ぶ。
// 非表示の間は呼ばず、再び表示されたとき(nowTicker がすぐ通知する)に時間が過ぎていれば呼ぶ。
// 一覧・カレンダー・通知が同じ通知で動くため、取得のタイミングも揃う。
export function useAutoRefresh(refresh: () => void) {
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    let lastRefreshedAt = Date.now();

    return subscribeNow(() => {
      if (document.hidden || Date.now() - lastRefreshedAt < AUTO_REFRESH_INTERVAL_MS) {
        return;
      }
      lastRefreshedAt = Date.now();
      refreshRef.current();
    });
  }, []);
}
