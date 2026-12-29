import { mkdtemp, readdir, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGroupOgpVersion, rankGroupKeywords, type OgpGroup } from '../../shared/groupOgp';
import type { ApiEvent } from '../../src/types/events';
import { createGroupOgpService } from './groupService';

const API = 'https://api.test';
const LOGO_URL = 'https://media.connpass.com/logo.png';

let cacheDir: string;
let group: OgpGroup;
let events: Partial<ApiEvent>[];
// 全コミュニティの直近のイベント。4つのうち4つに付く「初心者歓迎」が、どこにでも付く語になる
let directoryEvents: Partial<ApiEvent>[];
let failing: string[];
const render = vi.fn();

const recent = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
const directoryEvent = (uid: string, groupKey: string, keywords: string[]) => ({ uid, group_key: groupKey, started_at: recent, keywords });

const respond = async (input: string | URL) => {
  const url = String(input);
  if (failing.some((part) => url.includes(part))) {
    return new Response('', { status: 500 });
  }
  if (url.startsWith(`${API}/groups/g/events?`)) {
    return Response.json(events);
  }
  if (url.startsWith(`${API}/groups/g?`)) {
    return Response.json(group);
  }
  if (url.startsWith(`${API}/groups?`)) {
    return Response.json(['g', 'b', 'c', 'd'].map((key) => ({ key, title: key })));
  }
  if (url.startsWith(`${API}/events/year/`)) {
    return Response.json(directoryEvents);
  }
  if (url.startsWith(`${API}/events/upcoming?`)) {
    return Response.json([]);
  }
  return url.startsWith(API) ? new Response('', { status: 404 }) : new Response(url);
};
const fetchMock = vi.fn(respond);

const createService = () => createGroupOgpService({ apiOrigin: API, cacheDir, render });
const versionOf = () => getGroupOgpVersion(group, rankGroupKeywords(events as ApiEvent[]));
const groupFiles = () => readdir(join(cacheDir, 'group'));

beforeEach(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'ogp-group-test-'));
  group = { key: 'g', title: 'G', sub_title: 'サブ', image_url: LOGO_URL };
  events = [
    { uid: '1', open_status: 'open', keywords: ['初心者歓迎', 'Perl'] },
    { uid: '2', open_status: 'open', keywords: ['初心者歓迎', 'Perl', 'LT会'] },
  ];
  directoryEvents = [
    directoryEvent('1', 'g', ['初心者歓迎', 'Perl']),
    directoryEvent('b1', 'b', ['初心者歓迎', 'LT会']),
    directoryEvent('c1', 'c', ['初心者歓迎', 'LT会']),
    directoryEvent('d1', 'd', ['初心者歓迎']),
  ];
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

describe('createGroupOgpService', () => {
  it('ロゴと、どこにでも付く語を除いたキーワードで作り、2回目は作らずに返す', async () => {
    const service = createService();
    const version = versionOf();
    expect(await service('g.jpg', version)).toMatchObject({ status: 200, isFinal: true });
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ title: 'G' }), ['Perl', 'LT会'], Buffer.from(LOGO_URL));
    expect(await service('g.jpg', version)).toMatchObject({ status: 200, body: Buffer.from('jpeg'), isFinal: true });
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('イベントの画像とは別の場所に保存する', async () => {
    await createService()('g.jpg', versionOf());
    expect(await readdir(cacheDir)).toEqual(['group']);
    expect(await groupFiles()).toHaveLength(1);
  });

  it('同時に頼まれても1回だけ作る', async () => {
    const service = createService();
    await Promise.all([service('g.jpg'), service('g.jpg'), service('g.jpg')]);
    expect(render).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/groups/g?'))).toHaveLength(1);
  });

  it('どこにでも付く語が取れなくても作り、語は除かずに、あとで作り直す', async () => {
    failing = ['/events/year/'];
    const version = versionOf();
    expect(await createService()('g.jpg', version)).toMatchObject({ status: 200, isFinal: false });
    expect(render).toHaveBeenLastCalledWith(expect.anything(), ['初心者歓迎', 'Perl', 'LT会'], expect.anything());

    const [partial] = await groupFiles();
    const old = new Date(Date.now() - 11 * 60 * 1000);
    await utimes(join(cacheDir, 'group', partial), old, old);
    failing = [];
    expect(await createService()('g.jpg', version)).toMatchObject({ status: 200, isFinal: true });
    expect(render).toHaveBeenLastCalledWith(expect.anything(), ['Perl', 'LT会'], expect.anything());
    expect(await groupFiles()).toHaveLength(1);
  });

  it('どこにでも付く語の取得が遅くても期限までに返し、取得は打ち切らずに次の依頼で使う', async () => {
    let finish: () => void = () => {};
    const arrived = new Promise<void>((resolve) => { finish = resolve; });
    let yearSignal: AbortSignal | undefined;
    fetchMock.mockImplementation(async (input: string | URL, init?: RequestInit) => {
      if (String(input).includes('/events/year/')) {
        yearSignal = init?.signal ?? undefined;
        await arrived;
      }
      return respond(input);
    });
    const service = createService();
    const version = versionOf();
    const startedAt = Date.now();
    expect(await service('g.jpg', version)).toMatchObject({ status: 200, isFinal: false });
    expect(Date.now() - startedAt).toBeLessThan(3500);
    expect(render).toHaveBeenLastCalledWith(expect.anything(), ['初心者歓迎', 'Perl', 'LT会'], expect.anything());
    expect(yearSignal?.aborted).toBe(false);

    finish();
    await vi.waitFor(async () => {
      expect(await service('g.jpg', version)).toMatchObject({ status: 200, isFinal: true });
    });
    expect(render).toHaveBeenLastCalledWith(expect.anything(), ['Perl', 'LT会'], expect.anything());
  });

  it('どこにでも付く語が変わると、同じ版でも作り直して古い画像を消す', async () => {
    const version = versionOf();
    await createService()('g.jpg', version);
    const [before] = await groupFiles();
    directoryEvents = directoryEvents.map((event) => ({ ...event, keywords: ['Perl'] }));
    expect(await createService()('g.jpg', version)).toMatchObject({ status: 200, isFinal: true });
    expect(render).toHaveBeenLastCalledWith(expect.anything(), ['初心者歓迎', 'LT会'], expect.anything());
    const files = await groupFiles();
    expect(files).toHaveLength(1);
    expect(files[0]).not.toBe(before);
  });

  it('ロゴが取れなければ、長く保存させない', async () => {
    failing = ['logo.png'];
    expect(await createService()('g.jpg', versionOf())).toMatchObject({ status: 200, isFinal: false });
    expect(render).toHaveBeenCalledWith(expect.anything(), expect.anything(), null);
  });

  it('頼まれた版と違うものを返すときは、長く保存させない', async () => {
    const service = createService();
    expect(await service('g.jpg', 'zzz')).toMatchObject({ status: 200, isFinal: false });
    expect(await service('g.jpg')).toMatchObject({ status: 200, isFinal: false });
  });

  it('ないコミュニティと、知らない形の名前は 404、API が応答しなければ 502', async () => {
    const service = createService();
    expect(await service('none.jpg')).toEqual({ status: 404 });
    fetchMock.mockClear();
    expect(await service('..%2Fx.jpg')).toEqual({ status: 404 });
    expect(fetchMock).not.toHaveBeenCalled();
    failing = ['/groups/g?'];
    expect(await service('g.jpg')).toEqual({ status: 502 });
  });
});
