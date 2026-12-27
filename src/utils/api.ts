import axios from 'axios';
import type { ApiEvent, ApiGroup, ApiGroupDetail, ApiEventsSummary } from '../types/events';
import { sanitizeEventUrls, sanitizeGroupUrls } from './safeUrl';

export const EVENTS_API_URL = 'https://api.event.yamanashi.dev/events';
export const GROUPS_API_URL = 'https://api.event.yamanashi.dev/groups';
export const EVENTS_SUMMARY_API_URL = 'https://api.event.yamanashi.dev/summary/events';
export const GROUPS_SUMMARY_API_URL = 'https://api.event.yamanashi.dev/summary/groups';

export const EVENTS_FIELDS = [
  'uid',
  'title',
  'catch',
  'hash_tag',
  'event_url',
  'started_at',
  'ended_at',
  'updated_at',
  'open_status',
  'limit',
  'accepted',
  'owner_name',
  'place',
  'address',
  'group_key',
  'group_name',
  'group_url',
  'keywords',
  'image_url',
  'source',
].join(',');

export const GROUPS_FIELDS = [
  'key',
  'title',
  'image_url',
  'archive_source',
  'archive_url',
].join(',');

export const GROUPS_SUMMARY_FIELDS = [
  'key',
  'title',
  'sub_title',
  'image_url',
  'member_users_count',
  'archive_source',
  'archive_url',
].join(',');

export const GROUP_DETAIL_FIELDS = [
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

// 応答が返らないままの通信があると、それを待ち続けて以降の自動更新も止まるため、打ち切る。
export const REQUEST_TIMEOUT_MS = 30000;

// 障害時などに 200 で HTML や壊れた JSON が返ると、axios は文字列のまま渡してくる。
// そのまま使うと描画中に例外になるため、取得の失敗として扱う。
function ensureArray<T>(data: unknown): T[] {
  if (!Array.isArray(data)) {
    throw new Error('Unexpected API response');
  }
  return data as T[];
}

const inFlightEventsRequests = new Map<string, Promise<{ events: ApiEvent[]; lastModified: string | null }>>();

export async function fetchEvents(fields: string = EVENTS_FIELDS): Promise<{ events: ApiEvent[]; lastModified: string | null }> {
  const inFlight = inFlightEventsRequests.get(fields);
  if (inFlight) {
    return inFlight;
  }

  const request = axios.get(EVENTS_API_URL, { params: { fields }, timeout: REQUEST_TIMEOUT_MS })
    .then((res) => ({
      events: ensureArray<ApiEvent>(res.data).map(sanitizeEventUrls),
      lastModified: res.headers['last-modified'] ?? null,
    }))
    .finally(() => {
      inFlightEventsRequests.delete(fields);
    });

  inFlightEventsRequests.set(fields, request);

  return request;
}

const inFlightUpcomingEventsRequests = new Map<string, Promise<{ events: ApiEvent[]; lastModified: string | null }>>();

export async function fetchUpcomingEvents(fields: string = EVENTS_FIELDS): Promise<{ events: ApiEvent[]; lastModified: string | null }> {
  const inFlight = inFlightUpcomingEventsRequests.get(fields);
  if (inFlight) {
    return inFlight;
  }

  const request = axios.get(`${EVENTS_API_URL}/upcoming`, { params: { fields }, timeout: REQUEST_TIMEOUT_MS })
    .then((res) => ({
      events: ensureArray<ApiEvent>(res.data).map(sanitizeEventUrls),
      lastModified: res.headers['last-modified'] ?? null,
    }))
    .finally(() => {
      inFlightUpcomingEventsRequests.delete(fields);
    });

  inFlightUpcomingEventsRequests.set(fields, request);

  return request;
}

export async function fetchEventsByYear(year: number): Promise<{ events: ApiEvent[]; lastModified: string | null }> {
  const res = await axios.get(`${EVENTS_API_URL}/year/${year}`, { params: { fields: EVENTS_FIELDS } });
  return {
    events: (res.data as ApiEvent[]).map(sanitizeEventUrls),
    lastModified: res.headers['last-modified'] ?? null,
  };
}

// 記録のある最初の年。main.tsx の START_YEAR と同じ
const FIRST_EVENT_YEAR = 2010;

// 過去から今後の予定まで、全期間のイベント。API では重い部類の処理なので、検索ページでだけ使い、
// 続けて使うときは取り直さない(searchData.ts)。
export async function fetchAllEvents(): Promise<ApiEvent[]> {
  const toYear = new Date().getFullYear() + 1;
  const res = await axios.get(`${EVENTS_API_URL}/range/from/${FIRST_EVENT_YEAR}/1/to/${toYear}/12`, {
    params: { fields: EVENTS_FIELDS },
    timeout: REQUEST_TIMEOUT_MS,
  });
  return ensureArray<ApiEvent>(res.data).map(sanitizeEventUrls);
}

// 開催時期によらず、中止になったものも含めて1件を引く。見つからなければ null。
// 説明文も一緒に受け取り、あとから取得し直さずに済むようにする。
export async function fetchEvent(uid: string): Promise<{ event: ApiEvent; lastModified: string | null } | null> {
  try {
    const res = await axios.get(`${EVENTS_API_URL}/${encodeURIComponent(uid)}`, { params: { fields: `${EVENTS_FIELDS},description` }, timeout: REQUEST_TIMEOUT_MS });
    // 障害時などに 200 で HTML が返ることがある(ensureArray と同じ理由)
    if (typeof res.data?.uid !== 'string') {
      throw new Error('Unexpected API response');
    }
    return {
      event: sanitizeEventUrls(res.data as ApiEvent),
      lastModified: res.headers?.['last-modified'] ?? null,
    };
  } catch (err) {
    if ((err as { response?: { status?: number } })?.response?.status === 404) {
      return null;
    }
    throw err;
  }
}

export type GroupEventsOrder = 'asc' | 'desc';

export type GroupEventsPageOptions = {
  fields?: string;
  page?: number;
  perPage?: number;
  order?: GroupEventsOrder;
};

export type GroupEventsPage = {
  events: ApiEvent[];
  lastModified: string | null;
  page: number | null;
  perPage: number | null;
  totalCount: number | null;
  totalPages: number | null;
};

function parseIntHeader(value: unknown): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function fetchGroupEvents(groupKey: string, options: GroupEventsPageOptions = {}): Promise<GroupEventsPage> {
  const { fields = EVENTS_FIELDS, page, perPage, order } = options;
  const params: Record<string, string | number> = { fields };
  if (page !== undefined) {
    params.page = page;
  }
  if (perPage !== undefined) {
    params.per_page = perPage;
  }
  if (order !== undefined) {
    params.order = order;
  }

  const res = await axios.get(`${GROUPS_API_URL}/${encodeURIComponent(groupKey)}/events`, { params });
  return {
    events: (res.data as ApiEvent[]).map(sanitizeEventUrls),
    lastModified: res.headers['last-modified'] ?? null,
    page: parseIntHeader(res.headers['x-page']),
    perPage: parseIntHeader(res.headers['x-per-page']),
    totalCount: parseIntHeader(res.headers['x-total-count']),
    totalPages: parseIntHeader(res.headers['x-total-pages']),
  };
}

export async function fetchEventDescription(uid: string, options?: { year?: number }): Promise<string> {
  const url = options?.year ? `${EVENTS_API_URL}/year/${options.year}` : EVENTS_API_URL;
  const res = await axios.get(url, { params: { fields: 'description', uid } });
  const event = Array.isArray(res.data) ? res.data[0] : res.data;
  return (event?.description ?? '') as string;
}

export async function fetchGroup(groupKey: string, fields: string = GROUP_DETAIL_FIELDS): Promise<ApiGroupDetail> {
  const res = await axios.get(`${GROUPS_API_URL}/${encodeURIComponent(groupKey)}`, { params: { fields } });
  return sanitizeGroupUrls(res.data as ApiGroupDetail);
}

export async function fetchGroups(fields: string = GROUPS_FIELDS): Promise<ApiGroup[]> {
  const res = await axios.get(GROUPS_API_URL, { params: { fields }, timeout: REQUEST_TIMEOUT_MS });
  return ensureArray<ApiGroup>(res.data).map(sanitizeGroupUrls);
}

export async function fetchEventsSummary(): Promise<{ summary: ApiEventsSummary; lastModified: string | null }> {
  const res = await axios.get(EVENTS_SUMMARY_API_URL);
  return {
    summary: res.data as ApiEventsSummary,
    lastModified: res.headers['last-modified'] ?? null,
  };
}

export async function fetchGroupStartYear(groupKey: string): Promise<number | null> {
  const res = await axios.get(`${GROUPS_SUMMARY_API_URL}/${encodeURIComponent(groupKey)}`, { params: { fields: 'start_year' } });
  const startYear = res.data?.start_year;
  return typeof startYear === 'number' && Number.isFinite(startYear) ? startYear : null;
}
