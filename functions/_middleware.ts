import { enrichEventsWithGroups, isFutureEvent, isPastEvent, isVisibleEvent } from '../src/utils/eventGroups';
import { collectActiveGroupKeys, splitGroupsByActivity } from '../src/utils/groupActivity';
import { sortByStartedAtAsc, sortByStartedAtDesc } from '../src/utils/eventSort';
import { countKeywords } from '../src/utils/eventKeywords';
import { buildEventListJsonLd, buildGroupPageJsonLd, buildGroupsIndexJsonLd, buildReportsJsonLd, buildYearArchiveJsonLd } from '../src/utils/structuredData';
import { htmlToText, truncateText } from '../src/utils/htmlText';
import { sanitizeDescriptionHtml } from '../src/utils/descriptionHtml';
import { buildGroupExternalLinks, buildGroupPageUrl, buildGroupFeedUrl, buildGroupFeedTitle } from '../src/utils/groupPage';
import { API_ORIGIN, FIRST_EVENT_YEAR, ICAL_SOURCE_URL, PREFECTURE_NAME, REGION_NAME, SITE_NAME, SITE_URL } from '../src/utils/site';
import { withSecurityHeaders } from '../shared/securityHeaders';
import { buildSlidesShareUrl, isSlidesPath, SLIDES_META_DESCRIPTION, SLIDES_META_HEAD_HTML, SLIDES_META_IMAGE, SLIDES_META_TITLE } from '../shared/slidesMeta';
import { isSearchPath, SEARCH_META } from '../shared/searchMeta';
import { buildEventMeta, EVENT_META_HEAD_HTML, isLinkPreviewUserAgent, LARGE_CARD_HTML, type EventMeta } from '../shared/eventMeta';
import { buildGroupOgpPath, GROUP_OGP_KEYWORD_SOURCE_COUNT, rankGroupKeywords } from '../shared/groupOgp';
import { buildEventPageUrl, getEventUidFromCalendarPath, getEventUidFromPath, isEventCalendarPath, isEventPagePath, resolveEventUidRedirect } from '../src/utils/eventPage';
import { buildEventIcs } from '../src/utils/eventCalendar';
import { sanitizeEventUrls, sanitizeGroupUrls } from '../src/utils/safeUrl';
import { formatReportDate, formatReportSource, getEventReports, getGroupEventReports, groupReportsByYear, REPORTS_PATH } from '../src/utils/eventReports';
import { isRecapYear } from '../src/utils/recap';
import type { ApiEvent, ApiEventsSummary, ApiGroup, ApiGroupDetail, EventWithGroup } from '../src/types/events';

const EVENTS_API_URL = `${API_ORIGIN}/events`;
const GROUPS_API_URL = `${API_ORIGIN}/groups`;
const EVENTS_SUMMARY_API_URL = `${API_ORIGIN}/summary/events`;

const EVENTS_FIELDS = [
  'uid',
  'title',
  'catch',
  'hash_tag',
  'event_url',
  'started_at',
  'ended_at',
  'updated_at',
  'open_status',
  'owner_name',
  'place',
  'address',
  'group_key',
  'group_name',
  'group_url',
  'keywords',
  'image_url',
].join(',');

const GROUPS_FIELDS = ['key', 'title', 'image_url', 'archive_source', 'archive_url'].join(',');
const GROUPS_SUMMARY_FIELDS = ['key', 'title', 'sub_title', 'image_url', 'member_users_count', 'archive_source', 'archive_url'].join(',');

const GROUP_DETAIL_FIELDS = [
  'key',
  'title',
  'sub_title',
  'url',
  'description',
  'image_url',
  'website_url',
  'x_username',
  'facebook_url',
  'member_users_count',
  'archive_source',
  'archive_url',
].join(',');

const BOT_UA_PATTERN =
  /bot|spider|crawl|slurp|facebookexternalhit|whatsapp|pinterest|embedly|quora link preview|outbrain|w3c_validator|google-inspectiontool|telegram/i;

const FETCH_TIMEOUT_MS = 5000;
// ブラウザでイベントやコミュニティのページを開いたときは、共有用の案内を作るのにこれより長くは表示を待たせない
const PAGE_META_BROWSER_WAIT_MS = 1000;
const EVENT_CACHE_CONTROL = 'public, max-age=60';
// 恒久的な転送はブラウザに長く残るため、直せるように期限を付ける
const EVENT_REDIRECT_CACHE_CONTROL = 'public, max-age=86400';
// サイト全体のカレンダーを購読する URL。/calendar.ics は以前案内していたもので、登録したままの人のために残す
const SITE_CALENDAR_PATHS = new Set(['/event.ics', '/calendar.ics']);
const SITE_CALENDAR_CACHE_CONTROL = 'public, max-age=600';
const MAX_LIST_ITEMS = 300;
// list_group_events の per_page 上限(APIドキュメント準拠)。bot向け
// レンダリングはクリック操作ができないため、1回のフェッチで取得できる
// 最大件数を使い、ページングなしで完結させる。
const GROUP_EVENTS_FETCH_PER_PAGE = 200;
// 特徴キーワードの集計対象件数。フロントエンド(Group.tsx)の
// GROUP_EVENTS_PAGE_SIZEと合わせ、「最初のページ相当」から算出する
// (直近の活動傾向を示す指標として安定させるため、全件からは集計しない)。
const GROUP_FEATURED_KEYWORDS_SOURCE_COUNT = 20;
const FEATURED_KEYWORDS_LIMIT = 5;
// ブラウザ向けのコミュニティのページの案内に使う、コミュニティとイベントの取得結果を保存する期間
const GROUP_META_CACHE_CONTROL = 'public, max-age=300';
// 案内の画像の版は直近20件(中止を含めて数える)のキーワードから決まるので、その件数だけ取る
const GROUP_META_EVENTS_PER_PAGE = GROUP_OGP_KEYWORD_SOURCE_COUNT;

type ResolvedPage =
  | { kind: 'root' }
  | { kind: 'events-archive' }
  | { kind: 'events-year'; year: number }
  | { kind: 'groups-index' }
  | { kind: 'reports' }
  | { kind: 'group'; key: string }
  | { kind: 'recap'; year: number };

type PageMeta = {
  title: string;
  // 共有したときのタイトル。省くと title と同じ
  ogTitle?: string;
  description: string;
  ogUrl: string;
  ogImage?: string;
  headExtraHtml?: string;
};

type BotPageData = PageMeta & {
  jsonLd: unknown;
  bodyHtml: string;
};

type MiddlewareContext = Parameters<PagesFunction>[0];

export const onRequest: PagesFunction = async (context) => {
  const response = await handleRequest(context);
  return withSecurityHeaders(response, new URL(context.request.url).pathname);
};

const handleRequest: PagesFunction = async (context) => {
  const { request, next } = context;
  const url = new URL(request.url);

  if ((request.method === 'GET' || request.method === 'HEAD') && isEventCalendarPath(url.pathname)) {
    return handleEventCalendar(url.pathname, request.method, context);
  }

  if ((request.method === 'GET' || request.method === 'HEAD') && ICAL_SOURCE_URL && SITE_CALENDAR_PATHS.has(url.pathname)) {
    return handleSiteCalendar(ICAL_SOURCE_URL, request.method, context);
  }

  if (request.method === 'GET' || request.method === 'HEAD') {
    const redirect = resolveEventUidRedirect(url.pathname);
    if (redirect) {
      return redirectTo(redirect, url);
    }
  }

  if (request.method !== 'GET') {
    return next();
  }

  // スライドモードは投影用なので、本文は作らず、共有したときのタイトル・説明・画像だけを入れる。
  // bot かどうかによらず入れる(recap と同じ。UA で見分けられない共有先もあるため)。
  if (isSlidesPath(url.pathname)) {
    return injectMetaOnly(await next(), buildSlidesPageData(url.search));
  }
  if (isSearchPath(url.pathname)) {
    return injectMetaOnly(await next(), SEARCH_META);
  }
  const ua = request.headers.get('user-agent') ?? '';
  if (isEventPagePath(url.pathname)) {
    return handleEventPage(url.pathname, ua, context);
  }
  const page = resolvePage(url.pathname);
  if (!BOT_UA_PATTERN.test(ua)) {
    if (page?.kind === 'recap') {
      return injectMetaOnly(await next(), buildRecapPageData(page.year));
    }
    if (page?.kind === 'group') {
      return handleGroupPageMeta(page.key, ua, context);
    }
    return next();
  }

  if (!page) {
    return next();
  }

  let data: BotPageData;
  try {
    data = await buildBotPageData(page);
  } catch (err) {
    console.error('prerender: failed to fetch data', err);
    return next();
  }

  const templatePath = page.kind === 'events-archive' ? '/events/' : '/';
  const templateResponse = await next(new URL(templatePath, url).toString());

  const contentType = templateResponse.headers.get('content-type') ?? '';
  if (!templateResponse.ok || !contentType.includes('text/html')) {
    return templateResponse;
  }

  return injectBotContent(templateResponse, data);
};

function redirectTo({ path, status }: { path: string; status: 301 | 302 }, from: URL): Response {
  const to = new URL(path, from);
  to.search = from.search;
  const headers = new Headers({ location: to.toString() });
  if (status === 301) {
    headers.set('cache-control', EVENT_REDIRECT_CACHE_CONTROL);
  }
  return new Response(null, { status, headers });
}

// イベントのページは検索結果に出さないので、本文は作らず、共有したときのタイトル・説明・画像だけを入れる。
// UA で見分けられない共有先もあるため、ブラウザにも同じものを返す。
async function handleEventPage(pathname: string, ua: string, { next, waitUntil }: MiddlewareContext): Promise<Response> {
  const uid = getEventUidFromPath(pathname);
  const isPreview = BOT_UA_PATTERN.test(ua) || isLinkPreviewUserAgent(ua);
  const loading = uid ? loadEventMeta(uid, waitUntil) : Promise.resolve(null);
  // ブラウザが待つのをやめても、取得は最後まで続けて保存し、次に開いたときに使う
  waitUntil(loading);
  const [response, meta] = await Promise.all([
    next(),
    isPreview ? loading : resolveWithin(loading, PAGE_META_BROWSER_WAIT_MS),
  ]);
  if (meta) {
    return injectMetaOnly(response, meta);
  }
  const rewriter = new HTMLRewriter().on('head', new AppendHtmlHandler(EVENT_META_HEAD_HTML));
  // 取得できなかったときも、共有先のカードがトップページのものとして扱われないようにする
  const pageUrl = uid && buildEventPageUrl(uid);
  if (pageUrl) {
    rewriter.on('meta[property="og:url"]', new AttrContentHandler('content', pageUrl));
  }
  return transformHtml(response, rewriter);
}

// コミュニティのページを、ボットではないものが開いたとき。本文は作らず、共有したときのタイトル・説明・画像だけを入れる
// (イベントのページと同じく、UA で見分けられない共有先もあるため)。
async function handleGroupPageMeta(key: string, ua: string, { next, waitUntil }: MiddlewareContext): Promise<Response> {
  const loading = loadGroupMeta(key, waitUntil);
  // ブラウザが待つのをやめても、取得は最後まで続けて保存し、次に開いたときに使う
  waitUntil(loading);
  const [response, meta] = await Promise.all([
    next(),
    isLinkPreviewUserAgent(ua) ? loading : resolveWithin(loading, PAGE_META_BROWSER_WAIT_MS),
  ]);
  return meta ? injectMetaOnly(response, meta) : response;
}

// 取得できなくても、内容がおかしくても、ページは表示できるよう null にする
async function loadGroupMeta(key: string, waitUntil: MiddlewareContext['waitUntil']): Promise<PageMeta | null> {
  try {
    const encodedKey = encodeURIComponent(key);
    const eventsUrl = new URL(withFields(`${GROUPS_API_URL}/${encodedKey}/events`, 'uid,open_status,keywords'));
    eventsUrl.searchParams.set('per_page', String(GROUP_META_EVENTS_PER_PAGE));
    eventsUrl.searchParams.set('order', 'desc');
    const [group, events] = await Promise.all([
      fetchCachedJson<ApiGroupDetail>(withFields(`${GROUPS_API_URL}/${encodedKey}`, GROUP_DETAIL_FIELDS), waitUntil),
      fetchCachedJson<ApiEvent[]>(eventsUrl.toString(), waitUntil),
    ]);
    // 不具合でコミュニティではないものが返ったときに使わない
    if (typeof group?.key !== 'string' || typeof group.title !== 'string') {
      return null;
    }
    return buildGroupMeta(sanitizeGroupUrls(group), rankGroupKeywords(Array.isArray(events) ? events : []));
  } catch (err) {
    console.error('group page: failed to build meta', err);
    return null;
  }
}

// ないものは null。続けて開かれたときに API へ問い合わせないよう、しばらく保存する
async function fetchCachedJson<T>(url: string, waitUntil: MiddlewareContext['waitUntil']): Promise<T | null> {
  const cached = await caches.default.match(url);
  if (cached) {
    return await cached.json() as T;
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`fetch failed: ${url} (${res.status})`);
  }
  const data = await res.json() as T;
  waitUntil(caches.default.put(url, Response.json(data, { headers: { 'cache-control': GROUP_META_CACHE_CONTROL } })));
  return data;
}

// 1件だけをカレンダーに登録する .ics。iPhone の Safari では、開くとそのまま追加の画面が出る
async function handleEventCalendar(pathname: string, method: string, { waitUntil }: MiddlewareContext): Promise<Response> {
  const uid = getEventUidFromCalendarPath(pathname);
  let ics: string | null = null;
  if (uid) {
    try {
      const event = await fetchEventByUid(uid, waitUntil);
      ics = event && buildEventIcs(event);
    } catch (err) {
      console.error('event calendar: failed to fetch event', err);
      return new Response('イベントを取得できませんでした', { status: 502, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  }
  if (!ics) {
    return new Response('イベントが見つかりませんでした', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  const filename = pathname.split('/').pop()!;
  return new Response(method === 'HEAD' ? null : ics, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      // attachment にすると、iPhone の Safari が追加の画面を出さずにファイルとして保存することがある。
      // 表示できないブラウザ(PC の Chrome など)は、inline でもダウンロードになる
      'content-disposition': `inline; filename="${filename}"`,
      'cache-control': EVENT_CACHE_CONTROL,
    },
  });
}

// サイト全体のカレンダー。転送をたどらないカレンダーアプリでも読めるよう、配信元の中身をそのまま返す
async function handleSiteCalendar(sourceUrl: string, method: string, { waitUntil }: MiddlewareContext): Promise<Response> {
  let ics: string;
  try {
    ics = await fetchSiteCalendar(sourceUrl, waitUntil);
  } catch (err) {
    console.error('site calendar: failed to fetch', err);
    return new Response('カレンダーを取得できませんでした', { status: 502, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  return new Response(method === 'HEAD' ? null : ics, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="event.ics"',
      'cache-control': SITE_CALENDAR_CACHE_CONTROL,
    },
  });
}

async function fetchSiteCalendar(url: string, waitUntil: MiddlewareContext['waitUntil']): Promise<string> {
  const cached = await caches.default.match(url);
  if (cached) {
    return cached.text();
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) {
    throw new Error(`fetch failed: ${url} (${res.status})`);
  }
  const ics = await res.text();
  // HTML などを渡すと、登録済みの予定が消えることがあるため、カレンダーでなければ返さない
  if (!ics.startsWith('BEGIN:VCALENDAR')) {
    throw new Error(`unexpected response: ${url}`);
  }
  waitUntil(caches.default.put(url, new Response(ics, { headers: { 'cache-control': SITE_CALENDAR_CACHE_CONTROL } })));
  return ics;
}

// 間に合わなければ null
async function resolveWithin<T>(promise: Promise<T>, waitMs: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), waitMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// 取得できなくても、内容がおかしくても、ページは表示できるよう null にする
async function loadEventMeta(uid: string, waitUntil: MiddlewareContext['waitUntil']): Promise<EventMeta | null> {
  try {
    const event = await fetchEventByUid(uid, waitUntil);
    return event && buildEventMeta(event);
  } catch (err) {
    console.error('event page: failed to build meta', err);
    return null;
  }
}

// 同じイベントが続けて開かれても API へ何度も問い合わせないよう、短い間だけ保存する
async function fetchEventByUid(uid: string, waitUntil: MiddlewareContext['waitUntil']): Promise<ApiEvent | null> {
  const url = withFields(`${EVENTS_API_URL}/${encodeURIComponent(uid)}`, EVENTS_FIELDS);
  const cached = await caches.default.match(url);
  if (cached) {
    return sanitizeEventUrls(await cached.json() as ApiEvent);
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`fetch failed: ${url} (${res.status})`);
  }
  const event = await res.json() as ApiEvent | null;
  // 不具合でイベントではないものが返ったときに、使ったり保存したりしない
  if (event?.uid !== uid) {
    throw new Error(`unexpected response: ${url}`);
  }
  waitUntil(caches.default.put(url, Response.json(event, { headers: { 'cache-control': EVENT_CACHE_CONTROL } })));
  return sanitizeEventUrls(event);
}

function resolvePage(pathname: string): ResolvedPage | null {
  if (pathname === '/') {
    return { kind: 'root' };
  }
  if (pathname === '/events' || pathname === '/events/') {
    return { kind: 'events-archive' };
  }
  const yearMatch = pathname.match(/^\/events\/(\d{4})\/?$/);
  if (yearMatch) {
    return { kind: 'events-year', year: Number(yearMatch[1]) };
  }
  if (pathname === '/groups' || pathname === '/groups/') {
    return { kind: 'groups-index' };
  }
  if (pathname === REPORTS_PATH || pathname === `${REPORTS_PATH}/`) {
    return { kind: 'reports' };
  }
  const recapMatch = pathname.match(/^\/recap\/(\d{4})\/?$/);
  if (recapMatch && isRecapYear(Number(recapMatch[1]))) {
    return { kind: 'recap', year: Number(recapMatch[1]) };
  }
  const groupMatch = pathname.match(/^\/groups\/([^/]+)\/?$/);
  if (groupMatch) {
    try {
      return { kind: 'group', key: decodeURIComponent(groupMatch[1]) };
    } catch {
      return null;
    }
  }
  return null;
}

async function buildBotPageData(page: ResolvedPage): Promise<BotPageData> {
  switch (page.kind) {
    case 'root':
      return buildRootPageData();
    case 'events-archive':
      return buildEventsArchivePageData();
    case 'events-year':
      return buildYearPageData(page.year);
    case 'groups-index':
      return buildGroupsIndexPageData();
    case 'reports':
      return buildReportsPageData();
    case 'group':
      return buildGroupPageData(page.key);
    case 'recap':
      return buildRecapPageData(page.year);
  }
}

function buildRecapPageData(year: number): BotPageData {
  const title = `${year}年のふりかえり - ${SITE_NAME}`;
  const description =
    `参加したイベントに★をつけると、${REGION_NAME}のITコミュニティでの${year}年をふりかえれます。` +
    '出会ったコミュニティや参加スタイルを1枚の画像にまとめて、シェアできます。';
  const url = `${SITE_URL}/recap/${year}`;

  return {
    title,
    description,
    ogUrl: url,
    ogImage: `${SITE_URL}/ogp-recap.png`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url,
    },
    bodyHtml: [
      `<h1>${year}年のふりかえり</h1>`,
      `<p>${escapeHtml(description)}</p>`,
      `<p><a href="${SITE_URL}/events/${year}">${year}年のイベント一覧</a></p>`,
    ].join(''),
    headExtraHtml: '<meta name="twitter:card" content="summary_large_image" />',
  };
}

function buildSlidesPageData(search: string): BotPageData {
  const url = buildSlidesShareUrl(search);
  return {
    title: SLIDES_META_TITLE,
    description: SLIDES_META_DESCRIPTION,
    ogUrl: url,
    ogImage: SLIDES_META_IMAGE,
    // injectMetaOnly では使わない
    jsonLd: null,
    bodyHtml: '',
    headExtraHtml: SLIDES_META_HEAD_HTML,
  };
}

async function buildRootPageData(): Promise<BotPageData> {
  const [rawEvents, groups] = await Promise.all([
    fetchEventsJson(withFields(EVENTS_API_URL, EVENTS_FIELDS)),
    fetchGroupsJson(withFields(GROUPS_API_URL, GROUPS_FIELDS)),
  ]);
  const events = enrichEventsWithGroups(rawEvents, groups);
  const now = new Date();
  const futureEvents = limitEvents(events.filter((event) => isFutureEvent(event, now)).sort(sortByStartedAtAsc));
  const pastEvents = limitEvents(events.filter((event) => isPastEvent(event, now)).sort(sortByStartedAtDesc));

  const bodyHtml = [
    `<h1>${SITE_NAME}</h1>`,
    `<p>${SITE_NAME} は、${PREFECTURE_NAME}内で開催されるIT勉強会の情報をまとめたサイトです。` +
      'イベント情報は connpass、コミュニティが提供するイベントカレンダー、過去イベントアーカイブから取得しています。</p>',
    '<h2>直近開催イベント</h2>',
    buildEventListHtml(futureEvents),
    '<h2>終了したイベント</h2>',
    buildEventListHtml(pastEvents),
  ].join('');

  return {
    title: `${SITE_NAME} - ${REGION_NAME}のIT勉強会イベント情報ポータルサイト`,
    description:
      `${SITE_NAME}は、${PREFECTURE_NAME}内で開催されるIT勉強会・イベント情報をまとめたポータルサイトです。` +
      'connpassやコミュニティのイベントカレンダー、過去の開催アーカイブから情報を集約し、直近の開催予定と過去イベントを一覧できます。',
    ogUrl: SITE_URL,
    jsonLd: buildEventListJsonLd([...futureEvents, ...pastEvents], `${SITE_URL}/`),
    bodyHtml,
  };
}

async function buildEventsArchivePageData(): Promise<BotPageData> {
  const summary = await fetchJson<ApiEventsSummary>(EVENTS_SUMMARY_API_URL);
  const yearsDesc = [...summary.years].sort((a, b) => b.year - a.year);

  const items = yearsDesc
    .map((y) => `<li><a href="${SITE_URL}/events/${y.year}">${y.year}年</a>(${y.event_count}件)</li>`)
    .join('');

  const bodyHtml = [
    '<h1>イベントアーカイブ</h1>',
    `<p>${FIRST_EVENT_YEAR}年から現在まで、${PREFECTURE_NAME}内で開催されたIT勉強会の記録を振り返れるイベントアーカイブです。</p>`,
    `<ul>${items}</ul>`,
  ].join('');

  return {
    title: `イベントアーカイブ - ${SITE_NAME}`,
    description: `${FIRST_EVENT_YEAR}年から現在まで、${PREFECTURE_NAME}内で開催されたIT勉強会の記録を振り返れるイベントアーカイブです。`,
    ogUrl: `${SITE_URL}/events`,
    ogImage: `${SITE_URL}/ogp-events.png`,
    jsonLd: buildYearArchiveJsonLd(yearsDesc.map((y) => y.year).sort((a, b) => a - b)),
    bodyHtml,
  };
}

async function buildYearPageData(year: number): Promise<BotPageData> {
  const [rawEvents, groups] = await Promise.all([
    fetchEventsJson(withFields(`${EVENTS_API_URL}/year/${year}`, EVENTS_FIELDS)),
    fetchGroupsJson(withFields(GROUPS_API_URL, GROUPS_FIELDS)),
  ]);
  const events = enrichEventsWithGroups(rawEvents, groups)
    .filter(isVisibleEvent)
    .sort(sortByStartedAtAsc);
  const renderedEvents = limitEvents(events);

  const bodyHtml = [`<h1>${year}年 開催イベント</h1>`, buildEventListHtml(renderedEvents)].join('');

  return {
    title: `${year}年 開催イベント - ${SITE_NAME}`,
    description: `${year}年に${PREFECTURE_NAME}内で開催されたIT勉強会・イベントの一覧です。全${events.length}件。`,
    ogUrl: `${SITE_URL}/events/${year}`,
    jsonLd: buildEventListJsonLd(renderedEvents, `${SITE_URL}/events/${year}`),
    bodyHtml,
  };
}

async function buildGroupsIndexPageData(): Promise<BotPageData> {
  const [groups, rawEvents] = await Promise.all([
    fetchGroupsJson(withFields(GROUPS_API_URL, GROUPS_SUMMARY_FIELDS)),
    fetchJson<Pick<ApiEvent, 'group_key'>[]>(withFields(EVENTS_API_URL, 'group_key')),
  ]);
  const activeGroupKeys = collectActiveGroupKeys(rawEvents);
  const { activeGroups, inactiveGroups } = splitGroupsByActivity(groups, activeGroupKeys);

  const bodyHtml = [
    '<h1>コミュニティ一覧</h1>',
    `<p>${PREFECTURE_NAME}内で活動するITコミュニティを紹介しています。気になるコミュニティを見つけたら、ページから過去の活動やイベント情報を確認できます。</p>`,
    '<h2>イベント情報のあるコミュニティ</h2>',
    buildGroupListHtml(activeGroups),
    '<h2>その他のコミュニティ</h2>',
    buildGroupListHtml(inactiveGroups),
  ].join('');

  return {
    title: `コミュニティ一覧 - ${SITE_NAME}`,
    description: `${PREFECTURE_NAME}内で活動するITコミュニティ${groups.length}件を紹介しています。気になるコミュニティのページから過去の活動やイベント情報を確認できます。`,
    ogUrl: `${SITE_URL}/groups`,
    jsonLd: buildGroupsIndexJsonLd([...activeGroups, ...inactiveGroups]),
    bodyHtml,
  };
}

function buildReportsPageData(): BotPageData {
  const reports = getEventReports();
  const description = `${REGION_NAME}のITコミュニティが公開した、イベントの開催レポートを紹介しています。記事は掲載元のサイトで開きます。`;

  const bodyHtml = [
    '<h1>開催レポート</h1>',
    `<p>${description}</p>`,
    ...groupReportsByYear(reports).map(({ year, reports: yearReports }) => {
      const items = yearReports
        .map((report) => (
          `<li><a href="${escapeHtml(report.url)}">${escapeHtml(report.title)}</a>` +
          `<span>${escapeHtml(report.community)}</span>` +
          `<time datetime="${escapeHtml(report.publishedAt)}">${formatReportDate(report.publishedAt, { withYear: true })}</time>` +
          `<span>${escapeHtml(formatReportSource(report))}</span></li>`
        ))
        .join('');
      return `<h2>${year}年</h2><ul>${items}</ul>`;
    }),
  ].join('');

  return {
    title: `開催レポート - ${SITE_NAME}`,
    description,
    ogUrl: `${SITE_URL}${REPORTS_PATH}`,
    jsonLd: buildReportsJsonLd(reports),
    bodyHtml,
  };
}

function buildGroupListHtml(groups: ApiGroup[]): string {
  if (groups.length === 0) {
    return '<p>該当するコミュニティはありません。</p>';
  }
  const items = groups
    .map((group) => {
      const subTitle = group.sub_title ? `<p>${escapeHtml(group.sub_title)}</p>` : '';
      return `<li><a href="${escapeHtml(buildGroupPageUrl(group.key))}">${escapeHtml(group.title)}</a>${subTitle}</li>`;
    })
    .join('');
  return `<ul>${items}</ul>`;
}

async function buildGroupPageData(key: string): Promise<BotPageData> {
  const encodedKey = encodeURIComponent(key);
  const [group, rawEvents] = await Promise.all([
    fetchJson<ApiGroupDetail>(withFields(`${GROUPS_API_URL}/${encodedKey}`, GROUP_DETAIL_FIELDS)).then(sanitizeGroupUrls),
    fetchEventsJson(withGroupEventsParams(`${GROUPS_API_URL}/${encodedKey}/events`, EVENTS_FIELDS)),
  ]);
  const events = enrichEventsWithGroups(rawEvents, [group]).filter(isVisibleEvent);
  const now = new Date();
  const upcomingEvents = limitEvents(events.filter((event) => isFutureEvent(event, now)).sort(sortByStartedAtAsc));
  const pastEvents = limitEvents(events.filter((event) => isPastEvent(event, now)).sort(sortByStartedAtDesc));

  const links = buildGroupExternalLinks(group)
    .map((link) => `<li><a href="${escapeHtml(link.url)}" rel="nofollow">${escapeHtml(link.label)}</a></li>`)
    .join('');

  const reports = getGroupEventReports(group.key)
    .map((report) => (
      `<li><a href="${escapeHtml(report.url)}">${escapeHtml(report.title)}</a>` +
      `<time datetime="${escapeHtml(report.publishedAt)}">${formatReportDate(report.publishedAt, { withYear: true })}</time></li>`
    ))
    .join('');

  const featuredKeywords = countKeywords(events.slice(0, GROUP_FEATURED_KEYWORDS_SOURCE_COUNT))
    .slice(0, FEATURED_KEYWORDS_LIMIT)
    .map(([keyword]) => keyword);

  const bodyHtml = [
    `<h1>${escapeHtml(group.title)}</h1>`,
    group.sub_title ? `<p>${escapeHtml(group.sub_title)}</p>` : '',
    featuredKeywords.length > 0 ? `<p>キーワード: ${featuredKeywords.map(escapeHtml).join('、')}</p>` : '',
    group.description ? sanitizeDescriptionHtml(group.description) : '',
    links ? `<ul>${links}</ul>` : '',
    '<h2>今後の開催予定</h2>',
    buildEventListHtml(upcomingEvents),
    '<h2>過去のイベント</h2>',
    buildEventListHtml(pastEvents),
    reports ? `<h2>開催レポート</h2><ul>${reports}</ul>` : '',
  ].filter(Boolean).join('');

  const feedUrl = buildGroupFeedUrl(group.key);
  const meta = buildGroupMeta(group, rankGroupKeywords(rawEvents));

  return {
    ...meta,
    jsonLd: buildGroupPageJsonLd(group, [...upcomingEvents, ...pastEvents]),
    bodyHtml,
    // RSS の案内はボットにだけ入れる。ブラウザではページ(Group.tsx)が自分で足す
    headExtraHtml: [
      meta.headExtraHtml ?? '',
      feedUrl
        ? `<link rel="alternate" type="application/rss+xml" ` +
          `title="${escapeHtml(buildGroupFeedTitle(group.title))}" ` +
          `href="${escapeHtml(feedUrl)}">`
        : '',
    ].join('') || undefined,
  };
}

// コミュニティのページを共有したときのタイトル・説明・画像。ボット向けの本文と、ブラウザ向けの案内で同じものを使う。
// 画像のキーワードはページの帯と同じく直近のイベントから数える
function buildGroupMeta(group: ApiGroupDetail, rankedKeywords: string[]): PageMeta {
  const ogpPath = buildGroupOgpPath(group, rankedKeywords);
  const descriptionText = group.description ? htmlToText(group.description) : '';
  return {
    title: `${group.title} - ${REGION_NAME}のITコミュニティ | ${SITE_NAME}`,
    description: truncateText(
      `${group.title}のイベント情報と開催履歴。${descriptionText || `${PREFECTURE_NAME}内で開催されるIT勉強会・イベント情報をまとめています。`}`,
      160,
    ),
    ogUrl: buildGroupPageUrl(group.key),
    ogImage: ogpPath ? `${SITE_URL}${ogpPath}` : undefined,
    headExtraHtml: ogpPath ? LARGE_CARD_HTML : undefined,
  };
}

function withFields(base: string, fields: string): string {
  const u = new URL(base);
  u.searchParams.set('fields', fields);
  return u.toString();
}

function withGroupEventsParams(base: string, fields: string): string {
  const u = new URL(withFields(base, fields));
  u.searchParams.set('per_page', String(GROUP_EVENTS_FETCH_PER_PAGE));
  // featuredKeywords はevents配列の先頭N件(直近のイベント)に依存する。
  // APIのデフォルト順序はdescだが、フロントエンド(Group.tsx)と同じく
  // 明示しておく。デフォルトの変更やCDN等の挙動差に左右されないため。
  u.searchParams.set('order', 'desc');
  return u.toString();
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) {
    throw new Error(`fetch failed: ${url} (${res.status})`);
  }
  return res.json() as Promise<T>;
}

// 外部の人が書いたURLが <a href> に入るため、受け取った時点で http/https 以外を除く
async function fetchEventsJson(url: string): Promise<ApiEvent[]> {
  return (await fetchJson<ApiEvent[]>(url)).map(sanitizeEventUrls);
}

async function fetchGroupsJson(url: string): Promise<ApiGroup[]> {
  return (await fetchJson<ApiGroup[]>(url)).map(sanitizeGroupUrls);
}

function limitEvents(events: EventWithGroup[]): EventWithGroup[] {
  return events.slice(0, MAX_LIST_ITEMS);
}

function buildEventListHtml(events: EventWithGroup[]): string {
  if (events.length === 0) {
    return '<p>該当するイベントはありません。</p>';
  }
  const items = events
    .map((event) => {
      const date = formatEventDate(event.started_at);
      const groupName = event.group_name ? escapeHtml(event.group_name) : '';
      const group = groupName
        ? event.group_key
          ? `<span><a href="${escapeHtml(buildGroupPageUrl(event.group_key))}">${groupName}</a></span>`
          : `<span>${groupName}</span>`
        : '';
      const place = event.place ? `<span>${escapeHtml(event.place)}</span>` : '';
      const title = event.event_url
        ? `<a href="${escapeHtml(event.event_url)}">${escapeHtml(event.title)}</a>`
        : escapeHtml(event.title);
      return (
        `<li>${title}` +
        `<time datetime="${escapeHtml(event.started_at)}">${escapeHtml(date)}</time>${group}${place}</li>`
      );
    })
    .join('');
  return `<ul>${items}</ul>`;
}

function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

class TextContentHandler implements HTMLRewriterElementContentHandlers {
  constructor(private readonly innerText: string) {}
  element(element: Element) {
    element.setInnerContent(this.innerText);
  }
}

class AttrContentHandler implements HTMLRewriterElementContentHandlers {
  constructor(private readonly name: string, private readonly value: string) {}
  element(element: Element) {
    element.setAttribute(this.name, this.value);
  }
}

class AppendHtmlHandler implements HTMLRewriterElementContentHandlers {
  constructor(private readonly html: string) {}
  element(element: Element) {
    element.append(this.html, { html: true });
  }
}

class SetInnerHtmlHandler implements HTMLRewriterElementContentHandlers {
  constructor(private readonly html: string) {}
  element(element: Element) {
    element.setInnerContent(this.html, { html: true });
  }
}

function buildMetaRewriter(data: PageMeta, headHtml: string): HTMLRewriter {
  const rewriter = new HTMLRewriter()
    .on('title', new TextContentHandler(data.title))
    .on('meta[name="description"]', new AttrContentHandler('content', data.description))
    .on('meta[property="og:title"]', new AttrContentHandler('content', data.ogTitle ?? data.title))
    .on('meta[property="og:description"]', new AttrContentHandler('content', data.description))
    .on('meta[property="og:url"]', new AttrContentHandler('content', data.ogUrl))
    .on('head', new AppendHtmlHandler(headHtml));

  if (data.ogImage) {
    rewriter.on('meta[property="og:image"]', new AttrContentHandler('content', data.ogImage));
  }
  return rewriter;
}

function injectMetaOnly(response: Response, data: PageMeta): Response {
  return transformHtml(response, buildMetaRewriter(data, data.headExtraHtml ?? ''));
}

function transformHtml(response: Response, rewriter: HTMLRewriter): Response {
  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok || !contentType.includes('text/html')) {
    return response;
  }
  const transformed = rewriter.transform(response);
  const headers = new Headers(transformed.headers);
  headers.delete('content-length');
  return new Response(transformed.body, {
    status: transformed.status,
    statusText: transformed.statusText,
    headers,
  });
}

function injectBotContent(response: Response, data: BotPageData): Response {
  const jsonLdText = JSON.stringify(data.jsonLd).replace(/</g, '\\u003c');
  const jsonLdScript = `<script type="application/ld+json">${jsonLdText}</script>`;

  const rewriter = buildMetaRewriter(data, jsonLdScript + (data.headExtraHtml ?? ''))
    .on('#root', new SetInnerHtmlHandler(data.bodyHtml));

  const transformed = rewriter.transform(response);
  const headers = new Headers(transformed.headers);
  headers.delete('content-length');
  headers.set('cache-control', 'public, max-age=120');
  headers.set('x-prerender', 'bot');
  const existingVary = headers.get('vary');
  headers.set('vary', existingVary ? `${existingVary}, User-Agent` : 'User-Agent');

  return new Response(transformed.body, {
    status: transformed.status,
    statusText: transformed.statusText,
    headers,
  });
}
