import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearKnownEventsMemory, COUNT_DAILY_WRITE_SQL, findKnownEventGroup, formatMetricDay, handleMetricsRequest, METRICS_MAX_BODY_BYTES, parseMetricsRequest, readMetricsLimits, RECORD_METRIC_SQL, type MetricsContext } from './metrics';

const SITE_ORIGIN = 'https://hub.yamanashi.dev';
const UPCOMING_URL = 'https://api.event.yamanashi.dev/events/upcoming?fields=uid,group_key';
const ALL_URL_PATTERN = /^https:\/\/api\.event\.yamanashi\.dev\/events\/range\/from\/\d{4}\/1\/to\/\d{4}\/12\?fields=uid,group_key$/;

const UPCOMING = [{ uid: 'event_2@connpass.com', group_key: 'kofu-mokumoku' }];
const ALL = [
  { uid: 'event_1@connpass.com', group_key: 'tech-mujin' },
  { uid: 'jag-2011-05-14-001@yamanashi-event-archive', group_key: null },
];

function makeRequest(body: string, headers: Record<string, string> = { origin: SITE_ORIGIN }): Request {
  const bytes = new TextEncoder().encode(body);
  return new Request(`${SITE_ORIGIN}/api/metrics`, { method: 'POST', body: bytes, headers: { 'content-length': String(bytes.byteLength), ...headers } });
}

// D1 の代わり。SQL ごとに、渡された値と結果を決める
function makeDb({ changes = 1 }: { changes?: number } = {}) {
  const run = vi.fn(async () => ({ success: true, meta: { changes } }));
  const bind = vi.fn<(...values: unknown[]) => { run: typeof run }>(() => ({ run }));
  const countRun = vi.fn(async () => ({ success: true }));
  const countWrite = vi.fn<(...values: unknown[]) => { run: typeof countRun }>(() => ({ run: countRun }));
  const prepare = vi.fn((sql: string) => (sql === COUNT_DAILY_WRITE_SQL ? { bind: countWrite } : { bind }));
  return { db: { prepare } as unknown as D1Database, prepare, bind, run, countWrite };
}

// テスト用の上限(本番の値ではない)
const LIMITS = { METRICS_ROW_CAP: '7', METRICS_DAILY_BUDGET: '300' };

// Cloudflare の caches.default の代わり。URL ごとに応答を覚える
function stubCache() {
  const store = new Map<string, Response>();
  vi.stubGlobal('caches', {
    default: {
      match: vi.fn(async (url: string) => store.get(url)?.clone()),
      put: vi.fn(async (url: string, response: Response) => {
        store.set(url, response);
      }),
    },
  });
  return store;
}

function stubApi(respond: (url: string) => Response | Promise<Response> = (url) => Response.json(url === UPCOMING_URL ? UPCOMING : ALL)) {
  const fetchMock = vi.fn(async (url: string) => respond(url));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// 応答のあとに行う処理(waitUntil)を、テストの中で待てるようにする
function makeContext(overrides: Partial<MetricsContext> = {}) {
  const pending: Promise<unknown>[] = [];
  const context: MetricsContext = { env: {}, waitUntil: (p) => pending.push(p), ...overrides };
  return { context, settle: async () => {
    while (pending.length > 0) {
      await Promise.all(pending.splice(0));
    }
  } };
}

beforeEach(() => {
  clearKnownEventsMemory();
  stubCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formatMetricDay', () => {
  it('日本時間の日付にする(UTC では前の日でも)', () => {
    expect(formatMetricDay(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
    expect(formatMetricDay(new Date('2026-12-31T14:59:59Z'))).toBe('2026-12-31');
  });
});

describe('parseMetricsRequest', () => {
  it('本番のサイトから送られた、一覧にある操作を受け取る。コミュニティの key は送られても使わない', async () => {
    const result = await parseMetricsRequest(makeRequest(JSON.stringify({ a: 'outbound', p: 'card-direct', e: 'event_1@connpass.com', g: 'fake' })));
    expect(result).toEqual({ ok: true, metric: { action: 'outbound', place: 'card-direct', eventUid: 'event_1@connpass.com' } });
  });

  it('ほかのサイトやプレビューからの送信は断る', async () => {
    const body = JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' });
    expect(await parseMetricsRequest(makeRequest(body, { origin: '' }))).toEqual({ ok: false, status: 403 });
    expect(await parseMetricsRequest(makeRequest(body, { origin: 'https://example.com' }))).toEqual({ ok: false, status: 403 });
    expect(await parseMetricsRequest(makeRequest(body, { origin: 'https://yamanashi-event.pages.dev' }))).toEqual({ ok: false, status: 403 });
  });

  it('本番のサイトの URL 以外(*.pages.dev など)に届いたものは、Origin を偽っていても断る', async () => {
    const body = JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' });
    for (const url of ['https://yamanashi-event-frontend.pages.dev/api/metrics', 'https://abc123.yamanashi-event-frontend.pages.dev/api/metrics', 'http://hub.yamanashi.dev/api/metrics']) {
      const request = new Request(url, { method: 'POST', body, headers: { origin: SITE_ORIGIN } });
      expect(await parseMetricsRequest(request)).toEqual({ ok: false, status: 403 });
    }
  });

  it('パスの書き方を変えたもの(末尾の /、% で書いた文字、大文字)は断る', async () => {
    const body = JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' });
    for (const path of ['/api/metrics/', '/api/%6Detrics', '/api/metrics%2F', '/API/metrics', '//api/metrics', '/api/./metrics/']) {
      const request = new Request(`${SITE_ORIGIN}${path}`, { method: 'POST', body, headers: { origin: SITE_ORIGIN } });
      expect(await parseMetricsRequest(request), path).toEqual({ ok: false, status: 403 });
    }
    // クエリは受け口の動きに関わらないので、付いていても受ける
    const withQuery = new Request(`${SITE_ORIGIN}/api/metrics?x=1`, { method: 'POST', body, headers: { origin: SITE_ORIGIN } });
    expect(await parseMetricsRequest(withQuery)).toMatchObject({ ok: true });
  });

  it('壊れた JSON や一覧にない操作は断る', async () => {
    expect(await parseMetricsRequest(makeRequest('{'))).toEqual({ ok: false, status: 400 });
    expect(await parseMetricsRequest(makeRequest('null'))).toEqual({ ok: false, status: 400 });
    expect(await parseMetricsRequest(makeRequest(JSON.stringify({ a: 'scroll', p: 'top' })))).toEqual({ ok: false, status: 400 });
  });

  it('大きすぎる内容は断る。文字数ではなくバイト数で数える', async () => {
    const ascii = JSON.stringify({ a: 'panel-open', p: 'top', pad: 'x'.repeat(METRICS_MAX_BODY_BYTES) });
    expect(await parseMetricsRequest(makeRequest(ascii))).toEqual({ ok: false, status: 413 });
    // 400文字でも、日本語なら 1200 バイトを超える
    const multibyte = JSON.stringify({ a: 'panel-open', p: 'top', pad: 'あ'.repeat(400) });
    expect(multibyte.length).toBeLessThan(METRICS_MAX_BODY_BYTES);
    expect(await parseMetricsRequest(makeRequest(multibyte))).toEqual({ ok: false, status: 413 });
  });

  it('Content-Length がなくても受け(HTTP/2・3 では省かれることがある)、大きさは読みながら数える', async () => {
    const stream = (text: string) => new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    });
    const makeStreamRequest = (text: string) => new Request(`${SITE_ORIGIN}/api/metrics`, {
      method: 'POST', body: stream(text), headers: { origin: SITE_ORIGIN }, duplex: 'half',
    } as RequestInit);
    const small = makeStreamRequest(JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' }));
    expect(small.headers.get('content-length')).toBeNull();
    expect(await parseMetricsRequest(small)).toEqual({ ok: true, metric: { action: 'panel-open', place: 'top', eventUid: 'event_1@connpass.com' } });
    expect(await parseMetricsRequest(makeStreamRequest('x'.repeat(METRICS_MAX_BODY_BYTES + 1)))).toEqual({ ok: false, status: 413 });
  });

  it('Content-Length が実際より小さくても、読んだバイト数で確かめる', async () => {
    const body = JSON.stringify({ a: 'panel-open', p: 'top', pad: 'x'.repeat(METRICS_MAX_BODY_BYTES) });
    expect(await parseMetricsRequest(makeRequest(body, { origin: SITE_ORIGIN, 'content-length': '10' }))).toEqual({ ok: false, status: 413 });
  });
});

describe('findKnownEventGroup', () => {
  it('開催予定と全期間の一覧から、実在するイベントのコミュニティを引く', async () => {
    stubApi();
    const { context } = makeContext();
    expect(await findKnownEventGroup('event_2@connpass.com', context)).toBe('kofu-mokumoku');
    expect(await findKnownEventGroup('event_1@connpass.com', context)).toBe('tech-mujin');
    expect(await findKnownEventGroup('jag-2011-05-14-001@yamanashi-event-archive', context)).toBe('');
    expect(await findKnownEventGroup('event_999@connpass.com', context)).toBeNull();
  });

  it('送られた uid ごとには問い合わせない。知らない uid がいくつ来ても、一覧を1回ずつ取るだけ', async () => {
    const fetchMock = stubApi();
    const { context } = makeContext();
    for (let i = 0; i < 50; i++) {
      await findKnownEventGroup(`event_${1000 + i}@connpass.com`, context);
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([UPCOMING_URL, expect.stringMatching(ALL_URL_PATTERN)]));
  });

  it('同時に来ても、一覧は1回だけ取る', async () => {
    const fetchMock = stubApi();
    const { context } = makeContext();
    await Promise.all(Array.from({ length: 10 }, (_, i) => findKnownEventGroup(`event_${i}@connpass.com`, context)));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('取った一覧はキャッシュに置き、開催予定は15分、全期間は1日で取り直す', async () => {
    stubApi();
    const { context, settle } = makeContext();
    await findKnownEventGroup('event_1@connpass.com', context);
    await settle();
    const put = vi.mocked(caches.default.put);
    const ages = Object.fromEntries(await Promise.all(put.mock.calls.filter(([url]) => !String(url).includes('metrics-stale')).map(async ([url, res]) => [
      String(url) === UPCOMING_URL ? 'upcoming' : 'all',
      (res as Response).headers.get('cache-control'),
    ])));
    expect(ages).toEqual({ upcoming: 'public, max-age=900', all: 'public, max-age=86400' });
    // API に届かないときのための予備は、別の鍵で長く持つ
    const staleAges = put.mock.calls.filter(([url]) => String(url).includes('metrics-stale')).map(([, res]) => (res as Response).headers.get('cache-control'));
    expect(staleAges).toEqual(['public, max-age=2592000', 'public, max-age=2592000']);
  });

  it('API に届かないときは数えず、しばらくは問い合わせ直さない', async () => {
    const fetchMock = stubApi(() => new Response('error', { status: 503 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { context } = makeContext();
    expect(await findKnownEventGroup('event_1@connpass.com', context)).toBeNull();
    expect(await findKnownEventGroup('event_1@connpass.com', context)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('API に届かないときは、Worker が入れ替わっていても、長く持つ予備の一覧で数え続ける', async () => {
    const store = stubCache();
    stubApi();
    const start = new Date('2027-01-02T00:00:00Z');
    const first = makeContext({ now: start });
    await findKnownEventGroup('event_1@connpass.com', first.context);
    await first.settle();

    // 別の Worker(手元の記憶なし)で、取り直しの期限が切れ、API にも届かない
    clearKnownEventsMemory();
    for (const key of [...store.keys()].filter((key) => !key.includes('metrics-stale'))) {
      store.delete(key);
    }
    const fetchMock = stubApi(() => new Response('error', { status: 503 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await findKnownEventGroup('event_1@connpass.com', makeContext({ now: start }).context)).toBe('tech-mujin');
    expect(await findKnownEventGroup('event_2@connpass.com', makeContext({ now: start }).context)).toBe('kofu-mokumoku');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('取り直しに失敗しても、前に取れた一覧で数え続ける', async () => {
    let isDown = false;
    const fetchMock = stubApi((url) => isDown ? new Response('error', { status: 503 }) : Response.json(url === UPCOMING_URL ? UPCOMING : ALL));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const start = new Date('2027-01-02T00:00:00Z');
    await findKnownEventGroup('event_1@connpass.com', makeContext({ now: start }).context);

    isDown = true;
    stubCache();
    const later = new Date(start.getTime() + 2 * 60 * 1000);
    fetchMock.mockClear();
    expect(await findKnownEventGroup('event_1@connpass.com', makeContext({ now: later }).context)).toBe('tech-mujin');
    expect(fetchMock).toHaveBeenCalled();
  });
});

describe('readMetricsLimits', () => {
  it('運営者が環境変数で決めた値を使う', () => {
    expect(readMetricsLimits({ METRICS_ROW_CAP: '12', METRICS_DAILY_BUDGET: '3400' })).toEqual({ rowCap: 12, dailyBudget: 3400 });
  });

  it('未設定のとき、正の整数でないときは、値を決めない(記録しない)', () => {
    expect(readMetricsLimits({})).toBeNull();
    expect(readMetricsLimits({ METRICS_ROW_CAP: '12' })).toBeNull();
    expect(readMetricsLimits({ METRICS_ROW_CAP: '0', METRICS_DAILY_BUDGET: '3400' })).toBeNull();
    expect(readMetricsLimits({ METRICS_ROW_CAP: '1.5', METRICS_DAILY_BUDGET: '3400' })).toBeNull();
    expect(readMetricsLimits({ METRICS_ROW_CAP: '12', METRICS_DAILY_BUDGET: '2万' })).toBeNull();
    expect(readMetricsLimits({ METRICS_ROW_CAP: ' 12', METRICS_DAILY_BUDGET: '3400' })).toBeNull();
  });
});

describe('handleMetricsRequest', () => {
  it('実在するイベントなら、日本時間の日付ごとに、操作・場所・イベント・コミュニティの回数を1つ増やす', async () => {
    stubApi();
    const { db, bind, run, countWrite } = makeDb();
    const { context, settle } = makeContext({ env: { METRICS_DB: db, ...LIMITS }, now: new Date('2026-12-31T15:30:00Z') });
    const body = JSON.stringify({ a: 'outbound', p: 'panel-button', e: 'event_1@connpass.com', g: 'fake' });

    const response = await handleMetricsRequest(makeRequest(body), context);
    await settle();

    expect(response.status).toBe(204);
    expect(vi.mocked(db.prepare)).toHaveBeenCalledWith(RECORD_METRIC_SQL);
    expect(bind).toHaveBeenCalledWith('2027-01-01', 'outbound', 'panel-button', 'event_1@connpass.com', 'tech-mujin', 7, 300);
    expect(run).toHaveBeenCalledOnce();
    // 書き込んだので、その日の回数も1つ進める
    expect(countWrite).toHaveBeenCalledWith('2027-01-01');
  });

  it('コミュニティに属さないイベントは、key を空文字にする', async () => {
    stubApi();
    const { db, bind } = makeDb();
    const { context, settle } = makeContext({ env: { METRICS_DB: db, ...LIMITS }, now: new Date('2027-01-01T00:00:00Z') });
    await handleMetricsRequest(makeRequest(JSON.stringify({ a: 'panel-open', p: 'year', e: 'jag-2011-05-14-001@yamanashi-event-archive' })), context);
    await settle();
    expect(bind).toHaveBeenCalledWith('2027-01-01', 'panel-open', 'year', 'jag-2011-05-14-001@yamanashi-event-archive', '', 7, 300);
  });

  it('一覧にないイベントは記録しない(でたらめな uid で行を増やされない)', async () => {
    stubApi();
    const { db, prepare } = makeDb();
    const { context, settle } = makeContext({ env: { METRICS_DB: db, ...LIMITS } });
    const response = await handleMetricsRequest(makeRequest(JSON.stringify({ a: 'outbound', p: 'card-direct', e: 'event_999@connpass.com' })), context);
    await settle();
    expect(response.status).toBe(204);
    expect(prepare).not.toHaveBeenCalled();
  });

  it('上限に達していて行を書き換えなかったときは、その日の回数を進めない(1件への送信で1日の記録を止められない)', async () => {
    stubApi();
    const { db, run, countWrite } = makeDb({ changes: 0 });
    const { context, settle } = makeContext({ env: { METRICS_DB: db, ...LIMITS } });
    await handleMetricsRequest(makeRequest(JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' })), context);
    await settle();
    expect(run).toHaveBeenCalledOnce();
    expect(countWrite).not.toHaveBeenCalled();
  });

  it('上限の値が設定されていないときは、記録しない', async () => {
    stubApi();
    const { db, prepare } = makeDb();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { context, settle } = makeContext({ env: { METRICS_DB: db } });
    await handleMetricsRequest(makeRequest(JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' })), context);
    await settle();
    expect(prepare).not.toHaveBeenCalled();
  });

  it('D1 をつないでいないときは、何も記録せず、一覧も取らずに正常に終える', async () => {
    const fetchMock = stubApi();
    const waitUntil = vi.fn();
    const response = await handleMetricsRequest(makeRequest(JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' })), { env: { ...LIMITS }, waitUntil });
    expect(response.status).toBe(204);
    expect(waitUntil).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('記録に失敗しても、応答は変えず例外も外に出さない', async () => {
    stubApi();
    const { db, run } = makeDb();
    run.mockRejectedValueOnce(new Error('D1 is down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { context, settle } = makeContext({ env: { METRICS_DB: db, ...LIMITS } });
    const response = await handleMetricsRequest(makeRequest(JSON.stringify({ a: 'panel-open', p: 'top', e: 'event_1@connpass.com' })), context);
    await expect(settle()).resolves.toBeUndefined();
    expect(response.status).toBe(204);
  });

  it('断ったものは記録しない', async () => {
    const { db, prepare } = makeDb();
    const response = await handleMetricsRequest(makeRequest(JSON.stringify({ a: 'scroll', p: 'top' })), { env: { METRICS_DB: db, ...LIMITS }, waitUntil: () => {} });
    expect(response.status).toBe(400);
    expect(prepare).not.toHaveBeenCalled();
  });
});
