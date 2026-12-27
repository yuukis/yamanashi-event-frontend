import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/_middleware';
import { isSearchPath } from './searchMeta';

const appended: string[] = [];
class FakeHTMLRewriter {
  private handlers: { element: (element: unknown) => void }[] = [];
  on(selector: string, handler: { element: (element: unknown) => void }) {
    if (selector === 'head') this.handlers.push(handler);
    return this;
  }
  transform(response: Response) {
    this.handlers.forEach((handler) => handler.element({ append: (html: string) => appended.push(html) }));
    return response;
  }
}

describe('検索ページの meta', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('検索ページだけに当てはまる', () => {
    expect(isSearchPath('/search')).toBe(true);
    expect(isSearchPath('/search/')).toBe(true);
    expect(isSearchPath('/searching')).toBe(false);
  });

  it('検索エンジンに載せず、検索した言葉も入れない', async () => {
    vi.stubGlobal('HTMLRewriter', FakeHTMLRewriter);
    await onRequest({
      request: new Request('https://hub.yamanashi.dev/search?q=secret-word', { headers: { 'user-agent': 'Googlebot' } }),
      next: async () => new Response('', { headers: { 'content-type': 'text/html' } }),
      waitUntil: () => {},
    } as unknown as Parameters<typeof onRequest>[0]);
    expect(appended.join('')).toContain('<meta name="robots" content="noindex" />');
    expect(appended.join('')).not.toContain('secret-word');
  });
});
