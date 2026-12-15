const ALLOWED_HOSTS = new Set(['media.connpass.com', 'dl.qloba.info', 'yuukis.github.io']);
const CACHE_TTL_SECONDS = 86400;

export const onRequestGet: PagesFunction = async ({ request }) => {
  let target: URL;
  try {
    target = new URL(new URL(request.url).searchParams.get('url') ?? '');
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
    return new Response('Forbidden', { status: 403 });
  }

  const upstream = await fetch(target.toString(), {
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
