import { normalizeEventOgpVersion, parseEventOgpFile } from '../../../shared/eventOgp';
import { IMAGE_PROXY_ALLOWED_HOSTS } from '../../../shared/imageProxy';

const API_ORIGIN = 'https://api.event.yamanashi.dev';
// 共有先は数秒しか待たないため、代わりの画像を返す時間を残す。
// 画像を作るサーバーの期限(ogp/src/service.ts の TOTAL_TIMEOUT_MS)より長くすること。
const OGP_TIMEOUT_MS = 4000;
const FALLBACK_TIMEOUT_MS = 2000;
const FALLBACK_CACHE_CONTROL = 'public, max-age=60';

type Env = { ASSETS: { fetch: typeof fetch } };

function isImage(response: Response): boolean {
  return response.ok && (response.headers.get('content-type') ?? '').startsWith('image/');
}

// 版も付けて取りに行く。付けないと、途中で保存された古い画像が新しい版として返ることがある。
async function fetchOgpImage(file: string, query: string): Promise<Response | null> {
  try {
    const upstream = await fetch(`${API_ORIGIN}/ogp/event/${file}${query}`, { signal: AbortSignal.timeout(OGP_TIMEOUT_MS) });
    if (isImage(upstream)) {
      return new Response(upstream.body, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': upstream.headers.get('cache-control') ?? FALLBACK_CACHE_CONTROL,
        },
      });
    }
    console.error(`event ogp: ${file} returned ${upstream.status}`);
  } catch (err) {
    console.error('event ogp: failed to fetch image', err);
  }
  return null;
}

// 画像を作るサーバーが応答しないとき: イベント自身の画像
async function fetchEventImage(uid: string): Promise<Response | null> {
  try {
    const signal = AbortSignal.timeout(FALLBACK_TIMEOUT_MS);
    const res = await fetch(`${API_ORIGIN}/events/${encodeURIComponent(uid)}?fields=image_url`, { signal });
    const imageUrl = res.ok ? (await res.json() as { image_url?: string | null }).image_url : null;
    if (!imageUrl) {
      return null;
    }
    const url = new URL(imageUrl);
    if (url.protocol !== 'https:' || !IMAGE_PROXY_ALLOWED_HOSTS.has(url.hostname)) {
      return null;
    }
    const upstream = await fetch(url.toString(), { redirect: 'manual', signal });
    const contentType = upstream.headers.get('content-type') ?? '';
    // SVG は共有カードに使えず、中にスクリプトを書けるので返さない
    if (!isImage(upstream) || contentType.includes('svg')) {
      return null;
    }
    return new Response(upstream.body, {
      headers: { 'Content-Type': contentType, 'Cache-Control': FALLBACK_CACHE_CONTROL },
    });
  } catch (err) {
    console.error('event ogp: failed to fetch event image', err);
    return null;
  }
}

async function fetchSiteImage(env: Env, requestUrl: URL): Promise<Response> {
  const upstream = await env.ASSETS.fetch(new URL('/ogp.png', requestUrl).toString());
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': FALLBACK_CACHE_CONTROL },
  });
}

const handleRequest: PagesFunction<Env, 'file'> = async ({ request, params, env, waitUntil }) => {
  const file = String(params.file);
  const target = parseEventOgpFile(file);
  if (!target) {
    return new Response('Not Found', { status: 404 });
  }

  const url = new URL(request.url);
  const version = normalizeEventOgpVersion(url.searchParams.get('v'));
  const query = version && `?v=${version}`;
  const cacheKey = `${url.origin}/ogp/event/${file}${query}`;
  const cached = await caches.default.match(cacheKey);
  if (cached) {
    return cached;
  }

  const image = await fetchOgpImage(file, query);
  if (image) {
    waitUntil(caches.default.put(cacheKey, image.clone()));
    return image;
  }
  return await fetchEventImage(target.uid) ?? await fetchSiteImage(env, url);
};

export const onRequestGet = handleRequest;

// 先に種類だけを調べる共有先がある。用意しないと、サイトの HTML が返ってしまう。
export const onRequestHead: PagesFunction<Env, 'file'> = async (context) => {
  const { status, headers, body } = await handleRequest(context);
  // 保存用に複製した側が読み終わるまで終わらないため、待たない
  body?.cancel().catch(() => undefined);
  return new Response(null, { status, headers });
};
