import { getEventAnchorId } from './eventAnchors';
import { ARCHIVE_SOURCE, SITE_URL } from './site';

// イベントごとのページ(/event/…)の URL と uid の対応。Cloudflare Pages Functions からも使う。
const CONNPASS_UID_PATTERN = /^event_(\d+)@connpass\.com$/;
const ARCHIVE_UID_PATTERN = /^([\w-]+)@([\w.-]+)$/;
const EVENT_PATH_PATTERN = /^\/event\/([^/]+)\/?$/;
const EVENT_CALENDAR_PATH_PATTERN = /^\/event\/([^/]+)\.ics$/;
const CONNPASS_KEY_PATTERN = /^\d+$/;
const ARCHIVE_KEY_PATTERN = /^[\w-]+$/;

export function buildEventPagePath(uid: string): string | null {
  const connpassId = CONNPASS_UID_PATTERN.exec(uid)?.[1];
  if (connpassId) {
    return `/event/${connpassId}`;
  }
  const [, slug, source] = ARCHIVE_UID_PATTERN.exec(uid) ?? [];
  // 数字だけだと connpass のイベントと見分けられない
  return ARCHIVE_SOURCE && source === ARCHIVE_SOURCE && !CONNPASS_KEY_PATTERN.test(slug) ? `/event/${slug}` : null;
}

export function buildEventPageUrl(uid: string): string | null {
  const path = buildEventPagePath(uid);
  return path && `${SITE_URL}${path}`;
}

// ブログパーツ(ほかのサイトに埋め込まれる)からイベントを開くときのリンク先。
// このサイトのイベントのページを開き、そこから元ページ(connpass など)へ案内する。
// イベントのページを作れない形の uid だけ、元ページへ直接つなぐ。
export function buildEmbeddedEventLink(event: { uid: string; event_url?: string | null }): string | null {
  return buildEventPageUrl(event.uid) ?? (event.event_url || null);
}

export function getEventUidFromKey(key: string): string | null {
  if (CONNPASS_KEY_PATTERN.test(key)) {
    return `event_${key}@connpass.com`;
  }
  return ARCHIVE_SOURCE && ARCHIVE_KEY_PATTERN.test(key) ? `${key}@${ARCHIVE_SOURCE}` : null;
}

export function isEventPagePath(pathname: string): boolean {
  return EVENT_PATH_PATTERN.test(pathname);
}

export function getEventUidFromPath(pathname: string): string | null {
  const key = EVENT_PATH_PATTERN.exec(pathname)?.[1];
  return key ? getEventUidFromKey(key) : null;
}

// 1件だけをカレンダーに登録する .ics(/event/415940.ics など)。ページのないイベントにはない
export function buildEventCalendarPath(uid: string): string | null {
  const path = buildEventPagePath(uid);
  return path && `${path}.ics`;
}

export function isEventCalendarPath(pathname: string): boolean {
  return EVENT_CALENDAR_PATH_PATTERN.test(pathname);
}

export function getEventUidFromCalendarPath(pathname: string): string | null {
  const key = EVENT_CALENDAR_PATH_PATTERN.exec(pathname)?.[1];
  return key ? getEventUidFromKey(key) : null;
}

// API の uid をそのまま付けた URL(/event/event_415940@connpass.com など)の転送先。
// ほかのサービスが、短いURLの作り方を知らなくても、uid だけでリンクできるようにする。
export function resolveEventUidRedirect(pathname: string): { path: string; status: 301 | 302 } | null {
  const rawKey = EVENT_PATH_PATTERN.exec(pathname)?.[1];
  if (!rawKey) {
    return null;
  }
  let uid: string;
  try {
    uid = decodeURIComponent(rawKey);
  } catch {
    return null;
  }
  // @ のないものは短いURLのほう
  if (!uid.includes('@')) {
    return null;
  }
  const path = buildEventPagePath(uid);
  // ページのないイベントは、トップページのカードを指す。あとでページを作れるよう、恒久的な転送にはしない
  return path ? { path, status: 301 } : { path: `/#${getEventAnchorId(uid)}`, status: 302 };
}
