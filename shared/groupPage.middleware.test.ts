import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeEvent, makeGroupDetail } from '../src/test/fixtures';
import { onRequest } from '../functions/_middleware';
import { getGroupOgpVersion } from './groupOgp';

type Context = Parameters<typeof onRequest>[0];

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const cache = { match: vi.fn(), put: vi.fn() };
const waitUntil = vi.fn();

const group = makeGroupDetail({ key: 'jaws-ug-yamanashi', title: 'JAWS-UG山梨', image_url: 'https://media.connpass.com/logo.png' });
const events = [
  makeEvent({ uid: 'a', group_key: group.key, keywords: ['AWS', '初心者歓迎'] }),
  makeEvent({ uid: 'b', group_key: group.key, keywords: ['AWS'] }),
];

const TEMPLATE = '<html><head><title>Top</title><meta property="og:title" content="Top"><meta property="og:url" content="Top"><meta property="og:image" content="Top"></head><body><div id="root"></div></body></html>';

// 使っている書き換え(属性・中身・末尾への追加)だけをまねる
class FakeHTMLRewriter {
  private handlers: [string, { element: (element: unknown) => void }][] = [];
  on(selector: string, handler: { element: (element: unknown) => void }) {
    this.handlers.push([selector, handler]);
    return this;
  }
  transform() {
    const page = new DOMParser().parseFromString(TEMPLATE, 'text/html');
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
    next: async () => new Response(TEMPLATE, { headers: { 'content-type': 'text/html' } }),
    waitUntil,
  } as unknown as Context);
  return new DOMParser().parseFromString(await response.text(), 'text/html');
}

const respond = async (url: string) => (String(url).includes('/events?') ? Response.json(events) : Response.json(group));
const fetchMock = vi.fn(respond);
const og = (page: Document, name: string) => page.querySelector(`meta[property="og:${name}"]`)?.getAttribute('content');
const imageUrl = () => `https://hub.yamanashi.dev/ogp/group/jaws-ug-yamanashi.jpg?v=${getGroupOgpVersion(group, ['AWS', '初心者歓迎'])}`;

describe('コミュニティのページの共有カード', () => {
  beforeEach(() => {
    cache.match.mockReset().mockResolvedValue(undefined);
    cache.put.mockReset().mockResolvedValue(undefined);
    waitUntil.mockReset();
    fetchMock.mockReset().mockImplementation(respond);
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('HTMLRewriter', FakeHTMLRewriter);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('コミュニティの画像を大きなカードで出す', async () => {
    const page = await open('/groups/jaws-ug-yamanashi', 'Twitterbot/1.0');
    const version = getGroupOgpVersion(group, ['AWS', '初心者歓迎']);
    expect(page.querySelector('meta[property="og:image"]')?.getAttribute('content'))
      .toBe(`https://hub.yamanashi.dev/ogp/group/jaws-ug-yamanashi.jpg?v=${version}`);
    expect(page.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary_large_image');
    expect(page.querySelector('meta[property="og:image:width"]')?.getAttribute('content')).toBe('1200');
    expect(page.querySelector('link[rel="alternate"]')).not.toBeNull();
  });

  it('ブラウザにも、コミュニティのタイトルと画像を返す', async () => {
    const page = await open('/groups/jaws-ug-yamanashi', BROWSER_UA);
    expect(page.title).toBe('JAWS-UG山梨 - 山梨のITコミュニティ | Yamanashi Developer Hub');
    expect(og(page, 'title')).toBe(page.title);
    expect(og(page, 'url')).toBe('https://hub.yamanashi.dev/groups/jaws-ug-yamanashi');
    expect(og(page, 'image')).toBe(imageUrl());
    expect(page.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary_large_image');
    // RSS の案内はページが自分で足すので、二重にしない
    expect(page.querySelector('link[rel="alternate"]')).toBeNull();
    // ブラウザには本文を作らない
    expect(fetchMock.mock.calls.map(([url]) => String(url)).find((url) => url.includes('/events?'))).toContain('per_page=20');
  });

  it('続けて開かれたときは、保存したものを使い、API へ問い合わせない', async () => {
    await open('/groups/jaws-ug-yamanashi', BROWSER_UA);
    const saved = new Map(cache.put.mock.calls.map(([key, response]) => [key, response]));
    expect([...saved.values()].every((response) => response.headers.get('cache-control') === 'public, max-age=300')).toBe(true);
    cache.match.mockImplementation(async (url: string) => saved.get(url)?.clone());
    fetchMock.mockClear();
    expect(og(await open('/groups/jaws-ug-yamanashi', BROWSER_UA), 'image')).toBe(imageUrl());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('API が遅いとき、ブラウザは1秒で表示し、取得は続けて次のために保存する', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((url: string) => new Promise((resolve) => setTimeout(() => resolve(respond(url)), 1500)));
    const opening = open('/groups/jaws-ug-yamanashi', BROWSER_UA);
    await vi.advanceTimersByTimeAsync(1000);
    expect(og(await opening, 'title')).toBe('Top');
    await vi.advanceTimersByTimeAsync(500);
    await Promise.all(waitUntil.mock.calls.map(([promise]) => promise));
    expect(cache.put).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['取得に失敗した', async () => { throw new Error('timeout'); }],
    ['コミュニティがない', async () => new Response('', { status: 404 })],
    ['コミュニティではないものが返った', async () => Response.json({ detail: 'error' })],
  ])('%s ときも、サイト共通の内容でページを返す', async (_name, failing) => {
    fetchMock.mockImplementation(failing);
    const page = await open('/groups/jaws-ug-yamanashi', BROWSER_UA);
    expect(og(page, 'title')).toBe('Top');
    expect(og(page, 'image')).toBe('Top');
  });
});
