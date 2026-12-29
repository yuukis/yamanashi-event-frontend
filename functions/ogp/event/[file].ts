import { parseEventOgpFile } from '../../../shared/eventOgp';
import { IMAGE_PROXY_ALLOWED_HOSTS } from '../../../shared/imageProxy';
import { createOgpImageHandlers, FALLBACK_CACHE_CONTROL, FALLBACK_TIMEOUT_MS, isImage } from '../../../shared/ogpImageFunction';
import { API_ORIGIN } from '../../../src/utils/site';

// 画像を作るサーバーが応答しないとき: イベント自身の画像
async function fetchEventImage({ uid }: { uid: string }): Promise<Response | null> {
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

export const { onRequestGet, onRequestHead } = createOgpImageHandlers({
  kind: 'event',
  parse: parseEventOgpFile,
  fallback: fetchEventImage,
});
