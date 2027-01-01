import { normalizeMetric, type Metric } from '../src/utils/metricsCatalog';
import { API_ORIGIN, FIRST_EVENT_YEAR, SITE_URL } from '../src/utils/site';

// 使われ方の計測(#158)の受け口(functions/api/metrics.ts)の処理。
// functions/ の下にはテストを置けないので、ここに出してテストする。
//
// 残すのは「日ごとの合計回数」だけ。IP アドレス、Cookie、利用者を見分ける番号は受け取らず、記録もしない。
// テーブルの定義は db/metrics/migrations/、列の意味は docs/metrics.ja.md。
//
// 送られてきた内容は信頼しない。イベントは、手元に置いたイベントの一覧にあるものだけを数える。

export const METRICS_PATH = '/api/metrics';

// 送られてくるのは数十バイトの JSON。大きなものは読まずに断る
export const METRICS_MAX_BODY_BYTES = 1024;

// 日本時間。イベントも日本時間で数えている(サイトの地域はどこも日本国内)
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export type MetricsEnv = {
  // D1 をつないでいないとき(ローカル、プレビュー、設定前)は undefined。何も記録しない
  METRICS_DB?: D1Database;
  // 書き込みの上限。運営者が Pages の環境変数で決める(docs/metrics.ja.md)。ないときは既定の値
  METRICS_ROW_CAP?: string;
  METRICS_DAILY_BUDGET?: string;
};

export type MetricsContext = {
  env: MetricsEnv;
  waitUntil: (promise: Promise<unknown>) => void;
  now?: Date;
};

// 1つの行(日・操作・場所・イベント)が1日に数える回数と、1日に記録する回数の上限。
// 値は運営者が環境変数で決め、リポジトリには持たない
export type MetricsLimits = { rowCap: number; dailyBudget: number };

function readPositiveInteger(value: string | undefined): number | null {
  const parsed = Number(value);
  return value !== undefined && /^\d+$/.test(value) && parsed > 0 ? parsed : null;
}

// どちらかが未設定か正の整数でなければ null。そのときは記録しない
export function readMetricsLimits(env: MetricsEnv): MetricsLimits | null {
  const rowCap = readPositiveInteger(env.METRICS_ROW_CAP);
  const dailyBudget = readPositiveInteger(env.METRICS_DAILY_BUDGET);
  return rowCap !== null && dailyBudget !== null ? { rowCap, dailyBudget } : null;
}

// その日の記録が1日の上限(?7)に達していなければ、行の回数を1つ進める。行の上限(?6)に達した行は書き換えない。
// 1日の上限の確かめと書き込みを1つの文で行う
export const RECORD_METRIC_SQL =
  'INSERT INTO daily_counts (day, action, place, event_uid, group_key, count) ' +
  'SELECT ?1, ?2, ?3, ?4, ?5, 1 WHERE COALESCE((SELECT writes FROM daily_budget WHERE day = ?1), 0) < ?7 ' +
  'ON CONFLICT (day, action, place, event_uid, group_key) DO UPDATE SET count = count + 1 WHERE count < ?6';

// その日に記録した回数
export const READ_DAILY_WRITES_SQL = 'SELECT writes FROM daily_budget WHERE day = ?1';

// その日に記録した回数を1つ進める。行を実際に書き換えたときだけ呼ぶ
export const COUNT_DAILY_WRITE_SQL =
  'INSERT INTO daily_budget (day, writes) VALUES (?1, 1) ON CONFLICT (day) DO UPDATE SET writes = writes + 1';

export function formatMetricDay(now: Date): string {
  return new Date(now.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);
}

// ---- 実在するイベントの一覧 ----

// uid → コミュニティの key(ないときは空文字)
export type KnownEvents = ReadonlyMap<string, string>;

type EventList = {
  url: string;
  ttlSeconds: number;
};

const FETCH_TIMEOUT_MS = 5000;
const FIELDS = 'fields=uid,group_key';

// 全期間は約500件・数十KB。過去のイベントや、あとから足されるアーカイブのために1日1回取り直す
function allEventsList(now: Date): EventList {
  // 来年の予定まで。年が変わると URL も変わり、自然に取り直す
  const toYear = new Date(now.getTime() + JST_OFFSET_MS).getUTCFullYear() + 1;
  return { url: `${API_ORIGIN}/events/range/from/${FIRST_EVENT_YEAR}/1/to/${toYear}/12?${FIELDS}`, ttlSeconds: 86400 };
}

// 開催予定は数件・1KB 未満。新しく登録されたイベントは必ずここに入る。stream-x が X に告知した直後の
// 送客を取りこぼさないよう、15分ごとに取り直す
function upcomingEventsList(): EventList {
  return { url: `${API_ORIGIN}/events/upcoming?${FIELDS}`, ttlSeconds: 900 };
}

// 同じ Worker の中で続けて使うときは、キャッシュも読まずに済ませる(一覧を読み直す手間を省く)。
// 取り直しの間隔はキャッシュの期限で決まるので、ここは短く持つだけにする
const MEMORY_TTL_MS = 60 * 1000;
// API に届かなかったときは、この間は問い合わせ直さない(障害のときに、送信の数だけ問い合わせないように)
const RETRY_AFTER_MS = 60 * 1000;
const EMPTY_EVENTS: KnownEvents = new Map();
const memory = new Map<string, { events: KnownEvents; expiresAt: number }>();
const inFlight = new Map<string, Promise<KnownEvents | null>>();

// テスト用
export function clearKnownEventsMemory(): void {
  memory.clear();
  inFlight.clear();
}

function toKnownEvents(data: unknown): KnownEvents | null {
  if (!Array.isArray(data)) {
    return null;
  }
  const events = new Map<string, string>();
  for (const item of data) {
    if (typeof item?.uid === 'string') {
      events.set(item.uid, typeof item.group_key === 'string' ? item.group_key : '');
    }
  }
  return events;
}

// API に届かないときに使う予備。取り直しの期限とは別に長く持ち、Worker が入れ替わっても使えるようにする。
// キャッシュの鍵に使うだけで、この URL へ問い合わせることはない
const STALE_TTL_SECONDS = 30 * 86400;

function staleKey(list: EventList): string {
  return `${list.url}&metrics-stale=1`;
}

async function fetchList(list: EventList, waitUntil: MetricsContext['waitUntil']): Promise<KnownEvents | null> {
  const cache = caches.default;
  const cached = await cache.match(list.url);
  if (cached) {
    return toKnownEvents(await cached.json());
  }
  try {
    const res = await fetch(list.url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) {
      throw new Error(`metrics: failed to fetch ${list.url} (${res.status})`);
    }
    const data: unknown = await res.json();
    const events = toKnownEvents(data);
    if (!events) {
      throw new Error(`metrics: unexpected response ${list.url}`);
    }
    waitUntil(Promise.all([
      cache.put(list.url, Response.json(data, { headers: { 'cache-control': `public, max-age=${list.ttlSeconds}` } })),
      cache.put(staleKey(list), Response.json(data, { headers: { 'cache-control': `public, max-age=${STALE_TTL_SECONDS}` } })),
    ]));
    return events;
  } catch (err) {
    const stale = await cache.match(staleKey(list));
    if (stale) {
      console.error(err);
      return toKnownEvents(await stale.json());
    }
    throw err;
  }
}

// 手元に新しいものがあればそれを返す。取り直しに失敗したときは、古い一覧があればそれを使い続ける
async function loadList(list: EventList, { waitUntil, now = new Date() }: MetricsContext): Promise<KnownEvents | null> {
  const remembered = memory.get(list.url);
  if (remembered && remembered.expiresAt > now.getTime()) {
    return remembered.events;
  }
  let pending = inFlight.get(list.url);
  if (!pending) {
    pending = fetchList(list, waitUntil)
      .then((events) => {
        if (events) {
          memory.set(list.url, { events, expiresAt: now.getTime() + MEMORY_TTL_MS });
        }
        return events;
      })
      .catch((err: unknown) => {
        console.error(err);
        const events = remembered?.events ?? EMPTY_EVENTS;
        memory.set(list.url, { events, expiresAt: now.getTime() + RETRY_AFTER_MS });
        return events;
      })
      .finally(() => inFlight.delete(list.url));
    inFlight.set(list.url, pending);
  }
  return pending;
}

// 実在するイベントなら、そのコミュニティの key(ないときは空文字)。一覧にないとき、一覧を取れないときは null
export async function findKnownEventGroup(uid: string, context: MetricsContext): Promise<string | null> {
  const now = context.now ?? new Date();
  const [upcoming, all] = await Promise.all([loadList(upcomingEventsList(), context), loadList(allEventsList(now), context)]);
  return upcoming?.get(uid) ?? all?.get(uid) ?? null;
}

// ---- 受け口 ----

export type MetricsRequestResult =
  | { ok: true; metric: Metric }
  | { ok: false; status: 400 | 403 | 413 };

// 上限を超えたところで読むのをやめる(大きな送信を最後まで読み込まない)。超えたら null
async function readBodyWithin(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (!request.body) {
    return new Uint8Array();
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

// 受け取った内容を確かめ、記録してよい形にする。
// ほかのサイトからの送信と、一覧にない操作・場所は断る。
export async function parseMetricsRequest(request: Request): Promise<MetricsRequestResult> {
  // 本番のサイトの METRICS_PATH ちょうどに届き、本番のサイトのページから送られたものだけを受ける。
  // Pages は本番を *.pages.dev でも配信するが、そちらに届いたものは数えない。
  // パスも書き方を変えたもの(末尾の /、% で書いた文字など)は受けず、ゾーンの設定と同じ1つの URL に限る
  const siteOrigin = new URL(SITE_URL).origin;
  const url = new URL(request.url);
  if (url.origin !== siteOrigin || url.pathname !== METRICS_PATH || request.headers.get('origin') !== siteOrigin) {
    return { ok: false, status: 403 };
  }
  // HTTP/2・3 では Content-Length がないこともあるので、ないときも受け、読みながら大きさを数える
  const lengthHeader = request.headers.get('content-length');
  if (lengthHeader !== null && Number(lengthHeader) > METRICS_MAX_BODY_BYTES) {
    return { ok: false, status: 413 };
  }
  const bytes = await readBodyWithin(request, METRICS_MAX_BODY_BYTES);
  if (!bytes) {
    return { ok: false, status: 413 };
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { ok: false, status: 400 };
  }
  if (typeof body !== 'object' || body === null) {
    return { ok: false, status: 400 };
  }
  const { a, p, e } = body as Record<string, unknown>;
  const metric = normalizeMetric({ action: a, place: p, eventUid: e });
  return metric ? { ok: true, metric } : { ok: false, status: 400 };
}

export function buildRecordMetricStatement(db: D1Database, metric: Metric, groupKey: string, now: Date, { rowCap, dailyBudget }: MetricsLimits): D1PreparedStatement {
  return db.prepare(RECORD_METRIC_SQL).bind(
    formatMetricDay(now),
    metric.action,
    metric.place,
    // 主キーに含めるため、ないときは NULL ではなく空文字にする(NULL どうしは同じ行とみなされない)
    metric.eventUid ?? '',
    groupKey,
    rowCap,
    dailyBudget,
  );
}

// イベントに関わる操作は、実在するイベントのときだけ、そのコミュニティと一緒に記録する
async function recordMetric(db: D1Database, metric: Metric, context: MetricsContext): Promise<void> {
  const now = context.now ?? new Date();
  let groupKey = '';
  if (metric.eventUid !== null) {
    const found = await findKnownEventGroup(metric.eventUid, context);
    if (found === null) {
      return;
    }
    groupKey = found;
  }
  const limits = readMetricsLimits(context.env);
  if (!limits) {
    console.error('metrics: METRICS_ROW_CAP and METRICS_DAILY_BUDGET must be positive integers');
    return;
  }
  // どちらかの上限に達していて書き換えなかったときは、その日の回数も進めない
  const result = await buildRecordMetricStatement(db, metric, groupKey, now, limits).run();
  if ((result.meta?.changes ?? 0) > 0) {
    await db.prepare(COUNT_DAILY_WRITE_SQL).bind(formatMetricDay(now)).run();
  }
}

// 計測の失敗で、ページの操作を妨げない。送る側も応答を待たないので、確かめと記録は応答のあとに行う。
export async function handleMetricsRequest(request: Request, context: MetricsContext): Promise<Response> {
  const result = await parseMetricsRequest(request);
  if (!result.ok) {
    return new Response(null, { status: result.status });
  }
  const db = context.env.METRICS_DB;
  if (db) {
    context.waitUntil(
      recordMetric(db, result.metric, context).catch((err: unknown) => {
        console.error('metrics: failed to record', err);
      }),
    );
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
