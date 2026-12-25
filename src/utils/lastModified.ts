// 一覧の下の「最終更新」の日時。connpass にあるのにサイトに載っていないとき、
// 見た人が connpass の登録時刻と比べられるよう、分まで出す(秒は要らない)。
// ブラウザの言語に任せると英語では「12/25/2026, 12:18:24 PM」になるので、書き方を固定する。
// 年はカードと同じく、今年なら省く。読めない値は null(表示しない)。
export function formatLastModified(value: string, now: Date): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}年`;
  const minutes = `${date.getMinutes()}`.padStart(2, '0');
  return `${year}${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours()}:${minutes}`;
}
