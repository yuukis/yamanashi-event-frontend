import { SITE_URL } from './site';

// イベントごとのページ(/event/…)の URL と uid の対応。Cloudflare Pages Functions からも使う。
const CONNPASS_UID_PATTERN = /^event_(\d+)@connpass\.com$/;
const ARCHIVE_UID_PATTERN = /^([\w-]+)@yamanashi-event-archive$/;
const EVENT_PATH_PATTERN = /^\/event\/([^/]+)\/?$/;
const CONNPASS_KEY_PATTERN = /^\d+$/;
const ARCHIVE_KEY_PATTERN = /^[\w-]+$/;

export function buildEventPagePath(uid: string): string | null {
  const connpassId = CONNPASS_UID_PATTERN.exec(uid)?.[1];
  if (connpassId) {
    return `/event/${connpassId}`;
  }
  const slug = ARCHIVE_UID_PATTERN.exec(uid)?.[1];
  // 数字だけだと connpass のイベントと見分けられない
  return slug && !CONNPASS_KEY_PATTERN.test(slug) ? `/event/${slug}` : null;
}

export function buildEventPageUrl(uid: string): string | null {
  const path = buildEventPagePath(uid);
  return path && `${SITE_URL}${path}`;
}

export function getEventUidFromKey(key: string): string | null {
  if (CONNPASS_KEY_PATTERN.test(key)) {
    return `event_${key}@connpass.com`;
  }
  return ARCHIVE_KEY_PATTERN.test(key) ? `${key}@yamanashi-event-archive` : null;
}

export function isEventPagePath(pathname: string): boolean {
  return EVENT_PATH_PATTERN.test(pathname);
}

export function getEventUidFromPath(pathname: string): string | null {
  const key = EVENT_PATH_PATTERN.exec(pathname)?.[1];
  return key ? getEventUidFromKey(key) : null;
}
