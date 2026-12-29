import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from '../functions/ogp/group/[file]';

type Context = Parameters<typeof onRequestGet>[0];

const OGP_URL = 'https://api.event.yamanashi.dev/ogp/group/jaws-ug-yamanashi.jpg';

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

function get(path: string): Promise<Response> {
  return Promise.resolve(onRequestGet({
    request: new Request(`https://hub.yamanashi.dev/ogp/group/${path}`),
    params: { file: path.split('?')[0] },
    env: { ASSETS: { fetch: async () => image('image/png') } },
    waitUntil: vi.fn(),
  } as unknown as Context));
}

describe('functions/ogp/group', () => {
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
    stubFetch({ [`${OGP_URL}?v=abc`]: image('image/jpeg') });
    const response = await get('jaws-ug-yamanashi.jpg?v=abc');
    expect(response.headers.get('content-type')).toBe('image/jpeg');
    expect(cache.put).toHaveBeenCalledWith('https://hub.yamanashi.dev/ogp/group/jaws-ug-yamanashi.jpg?v=abc', expect.any(Response));
  });

  it('サーバーが応答しなければ、サイト共通の画像を返し、保存しない', async () => {
    stubFetch({ [OGP_URL]: new Response('Bad Gateway', { status: 502 }) });
    const response = await get('jaws-ug-yamanashi.jpg');
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('知らない形のファイル名は、どこにも取りに行かずに断る', async () => {
    const fetchMock = stubFetch({});
    expect((await get('jaws-ug-yamanashi.png')).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
