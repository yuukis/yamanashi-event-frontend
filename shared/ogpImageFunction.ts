import { API_ORIGIN } from '../src/utils/site';
import { normalizeEventOgpVersion } from './eventOgp';

// 共有カードの画像を返す Pages Function(functions/ogp/event・functions/ogp/group)の共通部分。
// Cloudflare に保存済みならそれを、なければ画像を作るサーバー(ogp/)から取って返し、
// 応答がなければ代わりの画像を返す。

// 共有先は数秒しか待たないため、代わりの画像を返す時間を残す。
// 画像を作るサーバーの期限(ogp/src/service.ts の TOTAL_TIMEOUT_MS)より長くすること。
const OGP_TIMEOUT_MS = 4000;
export const FALLBACK_TIMEOUT_MS = 2000;
export const FALLBACK_CACHE_CONTROL = 'public, max-age=60';

export type OgpFunctionEnv = { ASSETS: { fetch: typeof fetch } };
type Handler = PagesFunction<OgpFunctionEnv, 'file'>;

export function isImage(response: Response): boolean {
  return response.ok && (response.headers.get('content-type') ?? '').startsWith('image/');
}

// 版も付けて取りに行く。付けないと、途中で保存された古い画像が新しい版として返ることがある。
async function fetchOgpImage(kind: string, file: string, query: string): Promise<Response | null> {
  try {
    const upstream = await fetch(`${API_ORIGIN}/ogp/${kind}/${file}${query}`, { signal: AbortSignal.timeout(OGP_TIMEOUT_MS) });
    if (isImage(upstream)) {
      return new Response(upstream.body, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': upstream.headers.get('cache-control') ?? FALLBACK_CACHE_CONTROL,
        },
      });
    }
    console.error(`${kind} ogp: ${file} returned ${upstream.status}`);
  } catch (err) {
    console.error(`${kind} ogp: failed to fetch image`, err);
  }
  return null;
}

async function fetchSiteImage(env: OgpFunctionEnv, requestUrl: URL): Promise<Response> {
  const upstream = await env.ASSETS.fetch(new URL('/ogp.png', requestUrl).toString());
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': FALLBACK_CACHE_CONTROL },
  });
}

type Options<T> = {
  kind: 'event' | 'group';
  parse: (file: string) => T | null;
  // 画像を作るサーバーが応答しないときの代わり。なければサイト共通の画像
  fallback?: (target: T) => Promise<Response | null>;
};

export function createOgpImageHandlers<T>({ kind, parse, fallback }: Options<T>): { onRequestGet: Handler; onRequestHead: Handler } {
  const handleRequest: Handler = async ({ request, params, env, waitUntil }) => {
    const file = String(params.file);
    const target = parse(file);
    if (!target) {
      return new Response('Not Found', { status: 404 });
    }

    const url = new URL(request.url);
    const version = normalizeEventOgpVersion(url.searchParams.get('v'));
    const query = version && `?v=${version}`;
    const cacheKey = `${url.origin}/ogp/${kind}/${file}${query}`;
    const cached = await caches.default.match(cacheKey);
    if (cached) {
      return cached;
    }

    const image = await fetchOgpImage(kind, file, query);
    if (image) {
      waitUntil(caches.default.put(cacheKey, image.clone()));
      return image;
    }
    return (fallback && await fallback(target)) ?? await fetchSiteImage(env, url);
  };

  // 先に種類だけを調べる共有先がある。用意しないと、サイトの HTML が返ってしまう。
  const onRequestHead: Handler = async (context) => {
    const { status, headers, body } = await handleRequest(context);
    // 保存用に複製した側が読み終わるまで終わらないため、待たない
    body?.cancel().catch(() => undefined);
    return new Response(null, { status, headers });
  };

  return { onRequestGet: handleRequest, onRequestHead };
}
