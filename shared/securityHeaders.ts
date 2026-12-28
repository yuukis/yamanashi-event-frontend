import { API_ORIGIN, NOTIFY_ORIGIN, SYNC_ORIGIN } from '../src/utils/site';

// すべてのレスポンスに付けるセキュリティ関連のヘッダー。
// Cloudflare Pages の _headers は Pages Functions が返すレスポンスには
// 付かず、このサイトは全ページが functions/_middleware.ts を通るため、
// ミドルウェアでレスポンスに付け直す。

// 外部サイトへの埋め込み(<iframe>)を許すページ。ウィジェットはブログに
// 埋め込む前提、スライドは会場の表示用に埋め込まれうる。
const FRAMEABLE_PATH_PATTERN = /^\/(widget|slides)(\/|$)/;

// index.html の色モード判定のインラインスクリプトのハッシュ。
// スクリプトを書き換えたら更新すること(shared/securityHeaders.test.ts が検出する)。
export const INDEX_INLINE_SCRIPT_HASHES = ["'sha256-B7+evH9xNevGysrT2gbuNU1J3nvVQFiiDyTgdHIzqX8='"];

const CSP_DIRECTIVES: ReadonlyArray<[string, string[]]> = [
  ['default-src', ["'self'"]],
  ['script-src', ["'self'", ...INDEX_INLINE_SCRIPT_HASHES, 'https://static.cloudflareinsights.com']],
  // Chakra UI(emotion)が実行時に <style> を差し込むため、インラインのスタイルは許す
  ['style-src', ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com']],
  ['font-src', ["'self'", 'https://fonts.gstatic.com', 'data:']],
  // イベント画像やロゴは connpass など各地から来る。ふりかえり画像は blob:
  ['img-src', ["'self'", 'https:', 'data:', 'blob:']],
  // API・同期・通知の購読、Web Analytics、ふりかえり画像用のフォント
  [
    'connect-src',
    [
      "'self'",
      // パスを残すと、その URL ちょうどにしか通信できなくなるので、オリジンだけにする
      ...[API_ORIGIN, SYNC_ORIGIN, NOTIFY_ORIGIN]
        .filter((url) => url !== null)
        .map((url) => new URL(url).origin),
      'https://cloudflareinsights.com',
      'https://fonts.googleapis.com',
      'https://fonts.gstatic.com',
    ],
  ],
  // /widgets のプレビューは自サイトのウィジェットを iframe で出す
  ['frame-src', ["'self'"]],
  ['worker-src', ["'self'"]],
  ['manifest-src', ["'self'"]],
  ['object-src', ["'none'"]],
  ['base-uri', ["'self'"]],
  ['form-action', ["'self'"]],
];

export function isFrameablePath(pathname: string): boolean {
  return FRAMEABLE_PATH_PATTERN.test(pathname);
}

export function buildContentSecurityPolicy(pathname: string): string {
  const directives = [...CSP_DIRECTIVES];
  if (!isFrameablePath(pathname)) {
    directives.push(['frame-ancestors', ["'self'"]]);
  }
  return directives.map(([name, values]) => `${name} ${values.join(' ')}`).join('; ');
}

export function buildSecurityHeaders(pathname: string, contentType: string): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  };
  if (!isFrameablePath(pathname)) {
    headers['X-Frame-Options'] = 'SAMEORIGIN';
  }
  // 新しい外部の読み込み先や通信先を足すときは、CSP_DIRECTIVES にも足すこと。
  // 足し忘れるとブラウザがブロックし、その機能が動かなくなる。
  if (contentType.includes('text/html')) {
    headers['Content-Security-Policy'] = buildContentSecurityPolicy(pathname);
  }
  return headers;
}

// レスポンスのヘッダーは変更できないことがあるため、作り直して付ける。
// すでに付いているヘッダーは上書きしない。
export function withSecurityHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers);
  const securityHeaders = buildSecurityHeaders(pathname, headers.get('content-type') ?? '');
  for (const [name, value] of Object.entries(securityHeaders)) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
