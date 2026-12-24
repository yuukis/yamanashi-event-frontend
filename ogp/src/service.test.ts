import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOgpService } from './service';

const API = 'https://api.test';
const IMAGE_URL = 'https://media.connpass.com/a.png';
const LOGO_URL = 'https://media.connpass.com/logo.png';

let cacheDir: string;
let event: Record<string, unknown>;
let failing: string[];
const render = vi.fn();
const fetchMock = vi.fn(async (input: string | URL) => {
  const url = String(input);
  if (failing.some((part) => url.includes(part))) {
    return new Response('', { status: 500 });
  }
  if (url.startsWith(`${API}/events/event_1%40`)) {
    return Response.json(event);
  }
  if (url.startsWith(`${API}/groups?`)) {
    return Response.json([{ key: 'g', image_url: LOGO_URL }]);
  }
  return url.startsWith(API) ? new Response('', { status: 404 }) : new Response(url);
});

const createService = () => createOgpService({ apiOrigin: API, cacheDir, render });
const requestedUrls = () => fetchMock.mock.calls.map(([url]) => String(url));

beforeEach(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'ogp-test-'));
  event = { uid: 'event_1@connpass.com', title: 'A', started_at: '2026-12-27T17:30:00+09:00', ended_at: '2026-12-27T19:30:00+09:00', open_status: 'open', group_key: 'g', group_name: 'G', image_url: IMAGE_URL };
  failing = [];
  fetchMock.mockClear();
  render.mockReset().mockImplementation(async () => Buffer.from('jpeg'));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(cacheDir, { recursive: true, force: true });
});

describe('createOgpService', () => {
  it('イベントの画像とロゴを使って作り、2回目は作らずに返す', async () => {
    const service = createService();
    expect(await service('1.jpg')).toMatchObject({ status: 200, isComplete: true });
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ title: 'A' }), Buffer.from(IMAGE_URL), Buffer.from(LOGO_URL));
    expect(await service('1.jpg')).toMatchObject({ status: 200, body: Buffer.from('jpeg') });
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('同時に頼まれても1回だけ作る', async () => {
    const service = createService();
    await Promise.all([service('1.jpg'), service('1.jpg'), service('1.jpg')]);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('内容が変わると作り直し、古い画像を消す', async () => {
    const service = createService();
    await service('1.jpg');
    const [before] = await readdir(cacheDir);
    event.title = 'B';
    await service('1.jpg');
    const files = await readdir(cacheDir);
    expect(render).toHaveBeenCalledTimes(2);
    expect(files).toHaveLength(1);
    expect(files[0]).not.toBe(before);
  });

  it.each([['イベントの画像', 'a.png'], ['ロゴ', 'logo.png'], ['コミュニティの一覧', '/groups']])('%s が取れなくても作り、保存はしない', async (_name, part) => {
    failing = [part];
    expect(await createService()('1.jpg')).toMatchObject({ status: 200, isComplete: false });
    expect(await readdir(cacheDir)).toEqual([]);
  });

  it('読めない画像のときは、画像なしで作る', async () => {
    render.mockRejectedValueOnce(new Error('unsupported'));
    expect(await createService()('1.jpg')).toMatchObject({ status: 200, isComplete: false });
    expect(render).toHaveBeenLastCalledWith(expect.anything(), null, null);
  });

  it.each(['https://example.com/a.png', 'http://media.connpass.com/a.png', 'http://127.0.0.1:8001/', 'not a url'])('決まった置き場所にない画像 %s は取りに行かない', async (imageUrl) => {
    event.image_url = imageUrl;
    expect(await createService()('1.jpg')).toMatchObject({ status: 200 });
    expect(requestedUrls()).not.toContain(imageUrl);
    expect(render).toHaveBeenCalledWith(expect.anything(), null, expect.anything());
  });

  it('ないイベントと、知らない形の名前は 404、API が応答しなければ 502', async () => {
    const service = createService();
    expect(await service('2.jpg')).toEqual({ status: 404 });
    fetchMock.mockClear();
    expect(await service('..%2Fx.jpg')).toEqual({ status: 404 });
    expect(fetchMock).not.toHaveBeenCalled();
    failing = ['/events/'];
    expect(await service('1.jpg')).toEqual({ status: 502 });
  });

  it('描くのは1枚ずつ', async () => {
    let active = 0;
    let max = 0;
    render.mockImplementation(async () => {
      active += 1;
      max = Math.max(max, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return Buffer.from('jpeg');
    });
    fetchMock.mockImplementation(async (input) => (
      String(input).includes('/events/') ? Response.json({ ...event, group_key: null, image_url: null }) : new Response('', { status: 404 })
    ));
    const service = createService();
    await Promise.all(['1.jpg', '2.jpg', '3.jpg'].map(service));
    expect(render).toHaveBeenCalledTimes(3);
    expect(max).toBe(1);
  });
});
