import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { siteConfig } from '../site.config';
import { onRequest } from '../functions/_middleware';

type Handler = typeof onRequest;

const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:IT勉強会\r\nEND:VCALENDAR\r\n';
const SOURCE_URL = siteConfig.features.icalSourceUrl;

const cache = { match: vi.fn(), put: vi.fn() };
const fetchMock = vi.fn();
const waitUntil = vi.fn();
const next = vi.fn();

const request = (path: string, method = 'GET', handler: Handler = onRequest) => handler({
  request: new Request(`${siteConfig.site.url}${path}`, { method }),
  next,
  waitUntil,
} as unknown as Parameters<Handler>[0]);

describe('サイト全体のカレンダー', () => {
  beforeEach(() => {
    cache.match.mockReset().mockResolvedValue(undefined);
    cache.put.mockReset().mockResolvedValue(undefined);
    waitUntil.mockReset();
    next.mockReset().mockImplementation(async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
    fetchMock.mockReset().mockImplementation(async () => new Response(ICS));
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.doUnmock('../site.config');
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it.each(['/event.ics', '/calendar.ics', '/event.ics?t=1'])('%s で、配信元の中身をそのまま返す', async (path) => {
    const response = await request(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, max-age=600');
    expect(await response.text()).toBe(ICS);
    expect(fetchMock.mock.calls[0][0]).toBe(SOURCE_URL);
    expect(next).not.toHaveBeenCalled();
  });

  it('HEAD には、中身を付けずに返す', async () => {
    const response = await request('/event.ics', 'HEAD');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(await response.text()).toBe('');
  });

  it('続けて開かれたときは、保存したものを使う', async () => {
    await request('/event.ics');
    const [key, saved] = cache.put.mock.calls[0];
    expect(saved.headers.get('cache-control')).toBe('public, max-age=600');
    cache.match.mockImplementation(async (url: string) => (url === key ? saved : undefined));
    expect(await (await request('/calendar.ics')).text()).toBe(ICS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['エラー', async () => new Response(ICS, { status: 500 })],
    ['カレンダーではないもの', async () => new Response('<!doctype html>')],
    ['通信の失敗', async () => { throw new Error('timeout'); }],
  ])('配信元が%sのときは、502 を返し、保存しない', async (_name, respond) => {
    fetchMock.mockImplementation(respond);
    const response = await request('/event.ics');
    expect(response.status).toBe(502);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('配信元を設定していなければ、何もしない', async () => {
    vi.resetModules();
    vi.doMock('../site.config', () => ({
      siteConfig: { ...siteConfig, features: { ...siteConfig.features, icalSourceUrl: null } },
    }));
    const { onRequest: handler } = await import('../functions/_middleware');
    await request('/event.ics', 'GET', handler);
    expect(next).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
