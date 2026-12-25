// 曜日の文字色。ミニカレンダーの見出しと同じく、日曜は赤・土曜は青にする。
// 祝日はデータがないので色を付けない(カレンダーも同じ)。
export function getDayOfWeekColor(dayOfWeek: string): string | undefined {
  if (dayOfWeek === '日') return 'fg.impact';
  if (dayOfWeek === '土') return 'fg.primarySoft';
  return undefined;
}
