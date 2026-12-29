import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeEvent, makeGroupDetail } from '../src/test/fixtures';
import { onRequest } from '../functions/_middleware';
import { getGroupOgpVersion } from './groupOgp';

type Context = Parameters<typeof onRequest>[0];

const group = makeGroupDetail({ key: 'jaws-ug-yamanashi', title: 'JAWS-UG山梨', image_url: 'https://media.connpass.com/logo.png' });
const events = [
  makeEvent({ uid: 'a', group_key: group.key, keywords: ['AWS', '初心者歓迎'] }),
  makeEvent({ uid: 'b', group_key: group.key, keywords: ['AWS'] }),
];

// 使っている書き換え(属性・中身・末尾への追加)だけをまねる
class FakeHTMLRewriter {
  private handlers: [string, { element: (element: unknown) => void }][] = [];
  on(selector: string, handler: { element: (element: unknown) => void }) {
    this.handlers.push([selector, handler]);
    return this;
  }
  transform() {
    const page = new DOMParser().parseFromString(
      '<html><head><title>Top</title><meta property="og:image" content="Top"></head><body><div id="root"></div></body></html>',
      'text/html',
    );
    for (const [selector, handler] of this.handlers) {
      page.querySelectorAll(selector).forEach((element) => handler.element({
        setInnerContent: (text: string) => { element.textContent = text; },
        setAttribute: (name: string, value: string) => element.setAttribute(name, value),
        append: (html: string) => element.insertAdjacentHTML('beforeend', html),
      }));
    }
    return new Response(page.documentElement.outerHTML, { headers: { 'content-type': 'text/html' } });
  }
}

async function open(path: string, ua: string): Promise<Document> {
  const response = await onRequest({
    request: new Request(`https://hub.yamanashi.dev${path}`, { headers: { 'user-agent': ua } }),
    next: async () => new Response('', { headers: { 'content-type': 'text/html' } }),
    waitUntil: vi.fn(),
  } as unknown as Context);
  return new DOMParser().parseFromString(await response.text(), 'text/html');
}

describe('コミュニティのページの共有カード', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (
      String(url).includes('/events?') ? Response.json(events) : Response.json(group)
    )));
    vi.stubGlobal('HTMLRewriter', FakeHTMLRewriter);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('コミュニティの画像を大きなカードで出す', async () => {
    const page = await open('/groups/jaws-ug-yamanashi', 'Twitterbot/1.0');
    const version = getGroupOgpVersion(group, ['AWS', '初心者歓迎']);
    expect(page.querySelector('meta[property="og:image"]')?.getAttribute('content'))
      .toBe(`https://hub.yamanashi.dev/ogp/group/jaws-ug-yamanashi.jpg?v=${version}`);
    expect(page.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary_large_image');
    expect(page.querySelector('meta[property="og:image:width"]')?.getAttribute('content')).toBe('1200');
  });
});
