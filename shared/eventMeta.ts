import { formatEventPeriod } from '../src/utils/eventDetail';
import { isVisibleEvent } from '../src/utils/eventGroups';
import { buildEventPageUrl } from '../src/utils/eventPage';
import { truncateText } from '../src/utils/htmlText';
import { SITE_URL } from '../src/utils/site';
import type { ApiEvent } from '../src/types/events';

// イベントのページ(/event/…)を共有したときに出す、タイトル・説明・画像。

// 検索結果には出さない。主催者のページと競わず、検索した人が直接そちらへ行けるように。
export const EVENT_META_HEAD_HTML = '<meta name="robots" content="noindex" />';

const LARGE_CARD_HTML = '<meta name="twitter:card" content="summary_large_image" />';

const PREVIEW_UA_PATTERN = /preview|cardyb|hatena/i;

// リンクのカードを作るために読みに来たものか。ブラウザではページの表示を待たせないよう、
// イベントの取得をしない。ブラウザの UA は必ず Mozilla/ で始まる。
export function isLinkPreviewUserAgent(userAgent: string): boolean {
  return !userAgent.startsWith('Mozilla/') || PREVIEW_UA_PATTERN.test(userAgent);
}

// Cloudflare は UTC で動くため、日本時間の日付と時刻を持つ Date に直してから整形する
function toJstWallClock(iso: string): Date {
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? new Date(NaN) : new Date(new Date(time + 9 * 60 * 60 * 1000).toISOString().slice(0, 19));
}

export type EventMeta = {
  title: string;
  ogTitle: string;
  description: string;
  ogUrl: string;
  ogImage?: string;
  headExtraHtml: string;
};

export function buildEventMeta(event: ApiEvent): EventMeta {
  const ogTitle = isVisibleEvent(event) ? event.title : `【中止】${event.title}`;
  const description = [
    formatEventPeriod(toJstWallClock(event.started_at), toJstWallClock(event.ended_at)),
    event.place || event.address,
    event.group_name,
    event.catch,
  ].filter(Boolean).join(' ／ ');
  const image = event.image_url?.startsWith('https://') ? event.image_url : undefined;

  return {
    title: `${ogTitle} - Yamanashi Developer Hub`,
    ogTitle,
    description: truncateText(description, 160),
    ogUrl: buildEventPageUrl(event.uid) ?? SITE_URL,
    ogImage: image,
    headExtraHtml: EVENT_META_HEAD_HTML + (image ? LARGE_CARD_HTML : ''),
  };
}
