import { afterEach, describe, it, expect, vi } from 'vitest';
import { onRequest } from '../functions/_middleware';

type MiddlewareContext = Parameters<typeof onRequest>[0];

function makeContext(url: string, init: RequestInit = {}, response = new Response('<div id="root"></div>', { headers: { 'content-type': 'text/html' } })) {
  const next = vi.fn(async () => response);
  const context = { request: new Request(url, init), next, waitUntil: vi.fn() } as unknown as MiddlewareContext;
  return { context, next };
}

describe('onRequest security headers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds the security headers to pages served to browsers', async () => {
    // コミュニティのページは、ブラウザにも共有用の案内を作ろうとする。API には行かせない
    vi.stubGlobal('caches', { default: { match: vi.fn(async () => undefined), put: vi.fn() } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    const { context, next } = makeContext('https://hub.yamanashi.dev/groups/abc', { headers: { 'user-agent': 'Mozilla/5.0' } });

    const response = await onRequest(context);

    expect(next).toHaveBeenCalled();
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
  });

  it('lets widgets be embedded on other sites', async () => {
    const { context } = makeContext('https://hub.yamanashi.dev/widget/events');

    const response = await onRequest(context);

    expect(response.headers.get('x-frame-options')).toBeNull();
    expect(response.headers.get('content-security-policy')).not.toContain('frame-ancestors');
  });

  it('adds the headers to non-GET requests too', async () => {
    const { context } = makeContext('https://hub.yamanashi.dev/image-proxy', { method: 'HEAD' }, new Response(null, { headers: { 'content-type': 'image/png' } }));

    const response = await onRequest(context);

    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toBeNull();
  });
});
