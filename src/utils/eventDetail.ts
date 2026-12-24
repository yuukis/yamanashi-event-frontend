import type { ApiEvent } from '../types/events';

const DAY_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

const OTHER_SOURCE_LABEL = '開催ページ';

// 元ページへのリンクに出す行き先の名前。知られているサービス名だけを出し、
// それ以外はドメインを見せても伝わらないため「開催ページ」とする。
export function getEventSourceLabel(eventUrl: string): string {
  try {
    const { hostname } = new URL(eventUrl);
    return hostname === 'connpass.com' || hostname.endsWith('.connpass.com') ? 'connpass' : OTHER_SOURCE_LABEL;
  } catch {
    return OTHER_SOURCE_LABEL;
  }
}

// 元ページへ行くボタンの文言。「続きを…で読む」と同じ行き先だと分かるよう、サービス名があれば添える。
export function getEventCtaLabel(eventUrl: string, hasEnded: boolean): string {
  const label = getEventSourceLabel(eventUrl);
  if (!hasEnded) {
    return `${label}で詳細・申し込み`;
  }
  return label === OTHER_SOURCE_LABEL ? '開催ページを見る' : `${label}で開催ページを見る`;
}

function formatTime(date: Date): string {
  return `${date.getHours()}:${`${date.getMinutes()}`.padStart(2, '0')}`;
}

function formatMonthDay(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日(${DAY_OF_WEEK[date.getDay()]})`;
}

export function formatEventPeriod(start: Date, end: Date): string {
  const from = `${start.getFullYear()}年${formatMonthDay(start)} ${formatTime(start)}`;
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
    return `${from}〜`;
  }
  if (start.toDateString() === end.toDateString()) {
    return `${from}〜${formatTime(end)}`;
  }
  const endYear = start.getFullYear() === end.getFullYear() ? '' : `${end.getFullYear()}年`;
  return `${from}〜${endYear}${formatMonthDay(end)} ${formatTime(end)}`;
}

// 詳細パネルとイベントのページで、日付と時刻を2行に分けて出す。右に「カレンダーに登録」を置いても詰まらないように。
// 1行目はいつも始まりの日付だけにし、日をまたぐときは2行目の時刻のあとに終わりの日付を添える。
export function formatEventPeriodLines(start: Date, end: Date): [string, string] {
  const date = `${start.getFullYear()}年${formatMonthDay(start)}`;
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
    return [date, `${formatTime(start)}〜`];
  }
  if (start.toDateString() === end.toDateString()) {
    return [date, `${formatTime(start)}〜${formatTime(end)}`];
  }
  const endYear = start.getFullYear() === end.getFullYear() ? '' : `${end.getFullYear()}年`;
  return [date, `${formatTime(start)}〜${endYear}${formatMonthDay(end)} ${formatTime(end)}`];
}

// accepted は申し込みの人数で、実際に来た人数ではないため、終わったイベントでは「申し込み」とする。
// 0人は、connpass 以外で受け付けているイベントのこともあるので出さない。
export function formatEventSeats(event: Pick<ApiEvent, 'accepted' | 'limit'>, hasEnded: boolean): string | null {
  const parts = [];
  if (event.accepted) {
    parts.push(hasEnded ? `申し込み${event.accepted}人` : `${event.accepted}人が参加予定`);
  }
  if (event.limit) {
    parts.push(`定員${event.limit}人`);
  }
  return parts.length > 0 ? parts.join(' / ') : null;
}

type EventStatus = {
  is_cancelled: boolean;
  has_ended: boolean;
  is_ongoing: boolean;
  is_today: boolean;
  days_until: number;
};

export function getEventStatusText(d: EventStatus): string {
  if (d.is_cancelled) {
    return '中止になったイベント';
  }
  if (d.has_ended) {
    return '終了したイベント';
  }
  if (d.is_ongoing) {
    return '開催中';
  }
  if (d.is_today) {
    return '本日開催';
  }
  if (d.days_until === 1) {
    return '明日開催';
  }
  return `開催まであと${d.days_until}日`;
}
