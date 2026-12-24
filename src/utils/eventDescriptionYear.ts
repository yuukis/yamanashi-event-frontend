import type { ApiEvent } from '../types/events';

// 説明文を年別の一覧から引くときの年。API の年は日本時間で分けているため、端末の
// タイムゾーンで数えず(new Date().getFullYear() にしない)、日時の文字列から取る。
export function getEventDescriptionYear(event: Pick<ApiEvent, 'started_at'>): number {
  return Number(event.started_at.slice(0, 4));
}
