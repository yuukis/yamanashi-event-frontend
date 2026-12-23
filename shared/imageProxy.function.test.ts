import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from '../functions/image-proxy';
import { IMAGE_PROXY_CONTENT_SECURITY_POLICY } from './imageProxy';

type ProxyContext = Parameters<typeof onRequestGet>[0];

const SVG_URL = 'https://media.connpass.com/thumbs/logo.svg';

function makeContext(url: string): ProxyContext {
  return { request: new Request(url) } as unknown as ProxyContext;
}

describe('functions/image-proxy', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('SVG を中継するときも、スクリプトを動かさない CSP を付けて返す', async () => {
    const fetchMock = vi.fn(async () => new Response('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', {
      headers: { 'content-type': 'image/svg+xml' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(makeContext(`https://hub.yamanashi.dev/image-proxy?url=${encodeURIComponent(SVG_URL)}`));

    expect(fetchMock).toHaveBeenCalledWith(SVG_URL, expect.objectContaining({ redirect: 'manual' }));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/svg+xml');
    expect(response.headers.get('content-security-policy')).toBe(IMAGE_PROXY_CONTENT_SECURITY_POLICY);
  });
});
