import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeEvent } from '../src/test/fixtures';
import { onRequest } from '../functions/_middleware';

type Context = Parameters<typeof onRequest>[0];

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const event = makeEvent({ uid: 'event_415940@connpass.com', title: '忘年会2026' });

const cache = { match: vi.fn(), put: vi.fn() };
const fetchMock = vi.fn();
const waitUntil = vi.fn();

// 使っている書き換え(属性・中身・末尾への追加)だけをまねる
class FakeHTMLRewriter {
  private handlers: [string, { element: (element: unknown) => void }][] = [];
  on(selector: string, handler: { element: (element: unknown) => void }) {
    this.handlers.push([selector, handler]);
    return this;
  }
  transform() {
    const page = new DOMParser().parseFromString(
      '<html><head><title>Top</title><meta property="og:title" content="Top"><meta property="og:url" content="Top"><meta property="og:image" content="Top"></head></html>',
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

async function open(path: string, ua = BROWSER_UA): Promise<Document> {
  const response = await onRequest({
    request: new Request(`https://hub.yamanashi.dev${path}`, { headers: { 'user-agent': ua } }),
    next: async () => new Response('', { headers: { 'content-type': 'text/html' } }),
    waitUntil,
  } as unknown as Context);
  return new DOMParser().parseFromString(await response.text(), 'text/html');
}

const og = (page: Document, name: string) => page.querySelector(`meta[property="og:${name}"]`)?.getAttribute('content');

describe('イベントのページの meta', () => {
  beforeEach(() => {
    cache.match.mockReset().mockResolvedValue(undefined);
    cache.put.mockReset().mockResolvedValue(undefined);
    waitUntil.mockReset();
    fetchMock.mockReset().mockImplementation(async () => Response.json(event));
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('HTMLRewriter', FakeHTMLRewriter);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([['ブラウザ', BROWSER_UA], ['カードを作るもの', 'Twitterbot/1.0']])('%s に、イベントのタイトルと画像を返す', async (_name, ua) => {
    const page = await open('/event/415940', ua);
    expect(page.title).toBe('忘年会2026 - Yamanashi Developer Hub');
    expect(og(page, 'title')).toBe('忘年会2026');
    expect(og(page, 'image')).toContain('/ogp/event/415940.jpg?v=');
    expect(page.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
  });

  it('続けて開かれたときは、保存したものを使い、API へ問い合わせない', async () => {
    await open('/event/415940');
    const [key, saved] = cache.put.mock.calls[0];
    expect(saved.headers.get('cache-control')).toBe('public, max-age=60');
    cache.match.mockImplementation(async (url: string) => (url === key ? saved : undefined));
    expect(og(await open('/event/415940'), 'title')).toBe('忘年会2026');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('API が遅いとき、ブラウザは1秒で表示し、取得は続けて次のために保存する', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(Response.json(event)), 1500)));
    const opening = open('/event/415940');
    await vi.advanceTimersByTimeAsync(1000);
    expect(og(await opening, 'title')).toBe('Top');
    expect(cache.put).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    await Promise.all(waitUntil.mock.calls.map(([promise]) => promise));
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('API が遅くても、カードを作るものは待つ', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(Response.json(event)), 1500)));
    const opening = open('/event/415940', 'Twitterbot/1.0');
    await vi.advanceTimersByTimeAsync(1500);
    expect(og(await opening, 'title')).toBe('忘年会2026');
  });

  it('日時がおかしくても、サイト共通の内容でページを返す', async () => {
    fetchMock.mockImplementation(async () => Response.json({ ...event, started_at: '+275760-09-13T00:00:00Z' }));
    expect(og(await open('/event/415940'), 'title')).toBe('Top');
  });

  it.each([
    ['取得に失敗した', async () => { throw new Error('timeout'); }],
    ['イベントがない', async () => new Response('', { status: 404 })],
    ['null が返った', async () => Response.json(null)],
    ['イベントではないものが返った', async () => Response.json({ detail: 'error' })],
  ])('%s ときも、サイト共通の内容でページを返す', async (_name, respond) => {
    fetchMock.mockImplementation(respond);
    const page = await open('/event/415940');
    expect(og(page, 'title')).toBe('Top');
    expect(og(page, 'url')).toBe('https://hub.yamanashi.dev/event/415940');
    expect(page.querySelector('meta[name="robots"]')).not.toBeNull();
    expect(cache.put).not.toHaveBeenCalled();
  });
});

describe('カレンダーに登録する .ics', () => {
  const next = vi.fn(async () => new Response(''));
  const request = (path: string, method = 'GET') => onRequest({
    request: new Request(`https://hub.yamanashi.dev${path}`, { method }), next, waitUntil,
  } as unknown as Context);

  beforeEach(() => {
    next.mockClear();
    cache.match.mockReset().mockResolvedValue(undefined);
    cache.put.mockReset().mockResolvedValue(undefined);
    waitUntil.mockReset();
    fetchMock.mockReset().mockImplementation(async () => Response.json(event));
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('イベントの予定を、カレンダーのファイルとして返す', async () => {
    const response = await request('/event/415940.ics');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="415940.ics"');
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    const body = await response.text();
    expect(body).toContain('UID:event_415940@connpass.com\r\n');
    expect(body).toContain('SUMMARY:忘年会2026\r\n');
    expect(fetchMock.mock.calls[0][0]).toContain('/events/event_415940%40connpass.com?');
    expect(next).not.toHaveBeenCalled();
  });

  it('HEAD には本文を付けない', async () => {
    const response = await request('/event/415940.ics', 'HEAD');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
  });

  it('見つからないときは 404、取得できないときは 502 を返す', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 404 }));
    expect((await request('/event/415940.ics')).status).toBe(404);
    expect((await request('/event/%E3%81%82.ics')).status).toBe(404);
    fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
    expect((await request('/event/415940.ics')).status).toBe(502);
  });
});

describe('uid を付けたURL', () => {
  const next = vi.fn(async () => new Response(''));
  const request = (path: string, method = 'GET') => onRequest({
    request: new Request(`https://hub.yamanashi.dev${path}`, { method }), next, waitUntil,
  } as unknown as Context);

  beforeEach(() => {
    next.mockClear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(['GET', 'HEAD'])('%s を、API へ問い合わせずに短いURLへ転送する', async (method) => {
    const response = await request('/event/event_415940@connpass.com?utm_source=push', method);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://hub.yamanashi.dev/event/415940?utm_source=push');
    expect(response.headers.get('cache-control')).toBe('public, max-age=86400');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(next).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ページのないイベントは、期限を付けずに一時的に転送する', async () => {
    const response = await request('/event/abc%40google.com');
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toMatch(/^https:\/\/hub\.yamanashi\.dev\/#event-\w+$/);
    expect(response.headers.get('cache-control')).toBeNull();
  });

  it('GET と HEAD 以外は転送しない', async () => {
    await request('/event/event_415940@connpass.com', 'POST');
    expect(next).toHaveBeenCalledTimes(1);
  });
});
