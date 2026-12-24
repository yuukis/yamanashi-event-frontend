import { mkdtemp, readdir, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEventOgpVersion, type OgpEvent } from '../../shared/eventOgp';
import { createOgpService } from './service';

const API = 'https://api.test';
const IMAGE_URL = 'https://media.connpass.com/a.png';
const LOGO_URL = 'https://media.connpass.com/logo.png';

let cacheDir: string;
let event: Record<string, unknown>;
let failing: string[];
const render = vi.fn();
const respond = async (input: string | URL) => {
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
};
const fetchMock = vi.fn(respond);

const createService = () => createOgpService({ apiOrigin: API, cacheDir, render });
const versionOf = (target: Record<string, unknown>) => getEventOgpVersion(target as OgpEvent);
const countRequests = (part: string) => requestedUrls().filter((url) => url.includes(part)).length;
const requestedUrls = () => fetchMock.mock.calls.map(([url]) => String(url));

beforeEach(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'ogp-test-'));
  event = { uid: 'event_1@connpass.com', title: 'A', started_at: '2026-12-27T17:30:00+09:00', ended_at: '2026-12-27T19:30:00+09:00', open_status: 'open', group_key: 'g', group_name: 'G', image_url: IMAGE_URL };
  failing = [];
  fetchMock.mockReset().mockImplementation(respond);
  render.mockReset().mockImplementation(async () => Buffer.from('jpeg'));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await rm(cacheDir, { recursive: true, force: true });
});

describe('createOgpService', () => {
  it('イベントの画像とロゴを使って作り、2回目は作らずに返す', async () => {
    const service = createService();
    const version = versionOf(event);
    expect(await service('1.jpg', version)).toMatchObject({ status: 200, isFinal: true });
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ title: 'A' }), Buffer.from(IMAGE_URL), Buffer.from(LOGO_URL));
    expect(await service('1.jpg', version)).toMatchObject({ status: 200, body: Buffer.from('jpeg'), isFinal: true });
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('同時に頼まれても1回だけ作る', async () => {
    const service = createService();
    await Promise.all([service('1.jpg'), service('1.jpg'), service('1.jpg')]);
    expect(render).toHaveBeenCalledTimes(1);
    expect(countRequests('/events/')).toBe(1);
  });

  it('内容が変わった版を頼まれると、作り直して古い画像を消す', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const service = createService();
    await service('1.jpg', versionOf(event));
    const [before] = await readdir(cacheDir);
    event = { ...event, title: 'B' };
    vi.advanceTimersByTime(6000);
    expect(await service('1.jpg', versionOf(event))).toMatchObject({ status: 200, isFinal: true });
    const files = await readdir(cacheDir);
    expect(render).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'B' }), expect.anything(), expect.anything());
    expect(files).toHaveLength(1);
    expect(files[0]).not.toBe(before);
  });

  it('頼まれた版と違うものを返すときは、長く保存させない', async () => {
    const service = createService();
    expect(await service('1.jpg', 'zzz')).toMatchObject({ status: 200, isFinal: false });
    expect(await service('1.jpg')).toMatchObject({ status: 200, isFinal: false });
  });

  it('版を変えて何度も頼まれても、API へは続けて取りに行かない', async () => {
    const service = createService();
    for (const version of ['a', 'b', 'c', 'd']) {
      await service('1.jpg', version);
    }
    expect(countRequests('/events/')).toBe(1);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it.each([['イベントの画像', 'a.png'], ['ロゴ', 'logo.png'], ['コミュニティの一覧', '/groups']])('%s が取れなくても作り、しばらくは使い回して、あとで作り直す', async (_name, part) => {
    failing = [part];
    const version = versionOf(event);
    expect(await createService()('1.jpg', version)).toMatchObject({ status: 200, isFinal: false });
    expect(await createService()('1.jpg', version)).toMatchObject({ status: 200, isFinal: false });
    expect(render).toHaveBeenCalledTimes(1);

    const [partial] = await readdir(cacheDir);
    const old = new Date(Date.now() - 11 * 60 * 1000);
    await utimes(join(cacheDir, partial), old, old);
    failing = [];
    expect(await createService()('1.jpg', version)).toMatchObject({ status: 200, isFinal: true });
    expect(await readdir(cacheDir)).toHaveLength(1);
  });

  it('取得先が応答しなくても、期限までに画像なしで返す', async () => {
    fetchMock.mockImplementation((input: string | URL, init?: RequestInit) => (
      String(input).includes('/events/')
        ? respond(input)
        : new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('timeout'))))
    ));
    const startedAt = Date.now();
    expect(await createService()('1.jpg')).toMatchObject({ status: 200, isFinal: false });
    expect(Date.now() - startedAt).toBeLessThan(3500);
    expect(render).toHaveBeenCalledWith(expect.anything(), null, null);
  });

  it('一度に多く頼まれたら、画像を取りに行く前に断る', async () => {
    fetchMock.mockImplementation(async (input: string | URL) => (
      String(input).includes('/events/') ? Response.json(event) : respond(input)
    ));
    const service = createService();
    const results = await Promise.all(Array.from({ length: 100 }, (_, i) => service(`${i + 1}.jpg`)));
    const created = results.filter(({ status }) => status === 200).length;
    expect(created).toBeGreaterThan(0);
    expect(created).toBeLessThanOrEqual(8);
    expect(results.filter(({ status }) => status === 503)).toHaveLength(100 - created);
    expect(countRequests('a.png')).toBe(created);
    expect(await service('1.jpg')).toMatchObject({ status: 200 });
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
