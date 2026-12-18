import { IMAGE_PROXY_CACHE_TTL_SECONDS as CACHE_TTL_SECONDS, resolveImageProxyTarget } from '../shared/imageProxy';

export const onRequestGet: PagesFunction = async ({ request }) => {
  const target = resolveImageProxyTarget(request.url);
  if (!target.ok) {
    return new Response(target.status === 400 ? 'Bad Request' : 'Forbidden', { status: target.status });
  }

  // 許可した置き場所からほかの場所へ転送されないよう、リダイレクトはたどらずに断る
  const upstream = await fetch(target.url.toString(), {
    redirect: 'manual',
    cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
  });
  const contentType = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !contentType.startsWith('image/')) {
    return new Response('Bad Gateway', { status: 502 });
  }

  return new Response(upstream.body, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
