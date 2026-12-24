import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet, onRequestHead } from '../functions/ogp/event/[file]';

type Context = Parameters<typeof onRequestGet>[0];

const OGP_URL = 'https://api.event.yamanashi.dev/ogp/event/415940.jpg';
const EVENT_URL = 'https://api.event.yamanashi.dev/events/event_415940%40connpass.com?fields=image_url';
const IMAGE_URL = 'https://media.connpass.com/a.png';

const cache = { match: vi.fn(), put: vi.fn() };
const image = (type: string, cacheControl = 'public, max-age=86400') =>
  new Response(type, { headers: { 'content-type': type, 'cache-control': cacheControl } });

function stubFetch(responses: Record<string, Response>) {
  const fetchMock = vi.fn(async (url: string) => {
    const response = responses[url];
    if (!response) {
      throw new Error(`no response: ${url}`);
    }
    return response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function request(handler: typeof onRequestGet, path: string): Promise<Response> {
  return Promise.resolve(handler({
    request: new Request(`https://hub.yamanashi.dev/ogp/event/${path}`),
    params: { file: path.split('?')[0] },
    env: { ASSETS: { fetch: async () => image('image/png') } },
    waitUntil: vi.fn(),
  } as unknown as Context));
}

const get = (path: string) => request(onRequestGet, path);

describe('functions/ogp/event', () => {
  beforeEach(() => {
    cache.match.mockReset().mockResolvedValue(undefined);
    cache.put.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal('caches', { default: cache });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('作られた画像を返し、版ごとに保存する', async () => {
    // 版を付けずに取りに行くと、途中で保存された古い画像が返ることがある
    stubFetch({ [`${OGP_URL}?v=abc`]: image('image/jpeg') });
    const response = await get('415940.jpg?v=abc&x=1');
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(response.headers.get('cache-control')).toBe('public, max-age=86400');
    expect(cache.put).toHaveBeenCalledWith('https://hub.yamanashi.dev/ogp/event/415940.jpg?v=abc', expect.any(Response));
  });

  it('HEAD には、GET と同じヘッダーを本文なしで返す', async () => {
    stubFetch({ [OGP_URL]: image('image/jpeg') });
    const response = await request(onRequestHead, '415940.jpg');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(await response.text()).toBe('');
  });

  it('保存済みなら、サーバーへ取りに行かない', async () => {
    const fetchMock = stubFetch({});
    cache.match.mockResolvedValue(image('image/jpeg'));
    expect((await get('415940.jpg?v=abc')).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('サーバーが応答しなければ、イベント自身の画像を返し、保存しない', async () => {
    stubFetch({
      [OGP_URL]: new Response('Bad Gateway', { status: 502 }),
      [EVENT_URL]: Response.json({ image_url: IMAGE_URL }),
      [IMAGE_URL]: image('image/gif'),
    });
    const response = await get('415940.jpg');
    expect(response.headers.get('content-type')).toBe('image/gif');
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    expect(cache.put).not.toHaveBeenCalled();
  });

  it.each([
    ['イベントに画像がない', { [EVENT_URL]: Response.json({ image_url: null }) }],
    ['画像の置き場所が許可されていない', { [EVENT_URL]: Response.json({ image_url: 'https://example.com/a.png' }) }],
    ['画像が SVG', { [EVENT_URL]: Response.json({ image_url: IMAGE_URL }), [IMAGE_URL]: image('image/svg+xml') }],
    ['API も応答しない', {}],
  ])('%s ときは、サイト共通の画像を返す', async (_name, responses) => {
    stubFetch(responses);
    const response = await get('415940.jpg');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
  });

  it('知らない形のファイル名は、どこにも取りに行かずに断る', async () => {
    const fetchMock = stubFetch({});
    expect((await get('415940.png')).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
