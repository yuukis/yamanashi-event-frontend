import { describe, expect, it } from 'vitest';
import { resolveImageProxyTarget } from './imageProxy';

const proxied = (url: string) => `https://hub.yamanashi.dev/image-proxy?url=${encodeURIComponent(url)}`;

describe('resolveImageProxyTarget', () => {
  it('許可した置き場所の https の画像だけを中継する', () => {
    const result = resolveImageProxyTarget(proxied('https://media.connpass.com/thumbs/a.png'));
    expect(result.ok && result.url.toString()).toBe('https://media.connpass.com/thumbs/a.png');
  });

  it('ほかの置き場所や http は断る', () => {
    expect(resolveImageProxyTarget(proxied('https://example.com/a.png'))).toEqual({ ok: false, status: 403 });
    expect(resolveImageProxyTarget(proxied('http://media.connpass.com/a.png'))).toEqual({ ok: false, status: 403 });
  });

  it('url が無い・壊れているときは 400 にする', () => {
    expect(resolveImageProxyTarget('https://hub.yamanashi.dev/image-proxy')).toEqual({ ok: false, status: 400 });
    expect(resolveImageProxyTarget(proxied('not a url'))).toEqual({ ok: false, status: 400 });
  });
});
