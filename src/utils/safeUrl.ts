// APIから来るリンク先URLの検証。イベントのURLは iCalendar の取り込み元
// など外部の人が書いた値をそのまま含みうるため、javascript: 等の危険な
// スキームが <a href> や window.open に渡らないよう、受け取った時点で
// http/https 以外を取り除く。Cloudflare Pages Functions からも使う。
import type { ApiEvent, ApiGroup } from '../types/events';

export function isHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// http/https のURLならそのまま返し、それ以外は null にする。
export function toHttpUrlOrNull(url: unknown): string | null {
  return isHttpUrl(url) ? url : null;
}

// event_url は必須項目のため、不正な値は空文字にする。表示側は空文字を
// 「リンクなし」として扱い、リンク・開くボタン・QRコードを出さない。
export function sanitizeEventUrls<T extends Partial<ApiEvent>>(event: T): T {
  const sanitized = { ...event };
  if ('event_url' in sanitized) {
    sanitized.event_url = isHttpUrl(sanitized.event_url) ? sanitized.event_url : '';
  }
  if (sanitized.group_url != null) {
    sanitized.group_url = toHttpUrlOrNull(sanitized.group_url);
  }
  return sanitized;
}

const GROUP_URL_FIELDS = ['url', 'website_url', 'facebook_url', 'archive_url'] as const;

export function sanitizeGroupUrls<T extends ApiGroup>(group: T): T {
  const sanitized: Record<string, unknown> = { ...group };
  for (const field of GROUP_URL_FIELDS) {
    if (sanitized[field] != null) {
      sanitized[field] = toHttpUrlOrNull(sanitized[field]);
    }
  }
  return sanitized as T;
}
