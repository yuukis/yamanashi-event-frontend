// ほかのサイトの画像を自サイト経由で返す中継(/image-proxy)の決まりごと。
// 本番の Pages Function(functions/image-proxy.ts)と、開発サーバーの中継
// (vite.config.ts)の両方がこれを使う。アプリ(src/)はパスだけを
// src/utils/logoBackground.ts に持つ。

export const IMAGE_PROXY_PATH = '/image-proxy';

// 中継してよい画像の置き場所。コミュニティのロゴとイベント画像の置き場所に限る。
export const IMAGE_PROXY_ALLOWED_HOSTS: ReadonlySet<string> = new Set([
  'media.connpass.com',
  'dl.qloba.info',
  'yuukis.github.io',
]);

export const IMAGE_PROXY_CACHE_TTL_SECONDS = 86400;

export type ImageProxyTarget =
  | { ok: true; url: URL }
  | { ok: false; status: 400 | 403 };

// 中継へのリクエストの URL から、取りに行く画像の URL を取り出す。
export function resolveImageProxyTarget(requestUrl: string): ImageProxyTarget {
  let target: URL;
  try {
    target = new URL(new URL(requestUrl).searchParams.get('url') ?? '');
  } catch {
    return { ok: false, status: 400 };
  }
  if (target.protocol !== 'https:' || !IMAGE_PROXY_ALLOWED_HOSTS.has(target.hostname)) {
    return { ok: false, status: 403 };
  }
  return { ok: true, url: target };
}
