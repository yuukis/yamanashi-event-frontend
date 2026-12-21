import { AREA_ORDER, filterEventsByArea, getEventArea, getEventLocality } from './eventAreas';
import type { AreaKey } from './eventAreas';
import { filterEventsByGroup, isVisibleEvent } from './eventGroups';
import { filterEventsByKeyword } from './eventKeywords';
import { sortByStartedAtAsc } from './eventSort';
import type { ApiEvent, EventWithGroup } from '../types/events';

export const SLIDES_PATH = '/slides';

// スライドで使う項目だけを取得する。
export const SLIDE_EVENT_FIELDS = [
  'uid',
  'title',
  'catch',
  'event_url',
  'started_at',
  'ended_at',
  'updated_at',
  'open_status',
  'place',
  'address',
  'group_key',
  'group_name',
  'keywords',
  'image_url',
].join(',');

// 一覧スライドは 1 枚に 5 件まで。6 件以上は 5 件ずつ複数枚に分ける。
// 後ろの席から読める文字の大きさと行間(slides.css)のまま、本文の高さに収まるのが 5 件。
export const LIST_PAGE_SIZE = 5;

type RangeOption = { defaultValue: number; min: number; max: number };

export const SLIDE_INTERVAL_SECONDS: RangeOption = { defaultValue: 10, min: 5, max: 60 };
export const SLIDE_DAYS: RangeOption = { defaultValue: 60, min: 1, max: 180 };

// 長いタイトルは文字を小さくして、3 行(slides.css の .slides-event-title の上限)に収める。
// 30 文字を超えたら 64px → 44px(1 行に約 22 文字)、60 文字を超えたら 32px(約 30 文字)。
// 2023〜2026 年のタイトルは最長 50 文字で、44px の 3 行に収まる。60 文字を超える段は念のため。
// それでも 3 行を超える分は切る(会場や主催が本文の高さからはみ出さないように)。
export const LONG_TITLE_LENGTH = 30;
export const VERY_LONG_TITLE_LENGTH = 60;

const DAY_MS = 24 * 60 * 60 * 1000;
// 「あと◯日」をこの日数以内なら目立たせる。
const SOON_DAYS = 7;

// ダーク表示が既定。明るい会場でプロジェクターの黒が浮いて見えるときは ?theme=light にする。
// 表示の切り替えではスライド列を作り直さないよう、SlidesOptions とは別に扱う。
export type SlideTheme = 'dark' | 'light';
export const SLIDE_THEME_PARAM = 'theme';

export function parseSlideTheme(params: URLSearchParams): SlideTheme {
  return params.get(SLIDE_THEME_PARAM) === 'light' ? 'light' : 'dark';
}

// トップページの絞り込みを引き継いでスライドモードを開く URL。
// 絞り込みの優先順位(group > keyword > area)は parseSlidesOptions と同じなので、
// 効いている 1 つだけを渡す。
export function buildSlidesPath(filter: {
  group: string | null;
  keyword: string | null;
  area: AreaKey | null;
}): string {
  const params = new URLSearchParams();
  if (filter.group) {
    params.set('group', filter.group);
  } else if (filter.keyword) {
    params.set('keyword', filter.keyword);
  } else if (filter.area) {
    params.set('area', filter.area);
  }
  const query = params.toString();
  return query ? `${SLIDES_PATH}?${query}` : SLIDES_PATH;
}

export type SlidesOptions = {
  intervalSeconds: number;
  // 1 件ずつのスライドにする件数。null なら全件(既定)。
  // 一覧には期間内のすべてを載せ、主催は 1 件ずつのスライドにだけ出すので、既定では絞らない。
  limit: number | null;
  days: number;
  group: string | null;
  keyword: string | null;
  area: AreaKey | null;
};

export type ListSlide<T extends ApiEvent> = {
  kind: 'list';
  key: string;
  events: T[];
  page: number;
  pageCount: number;
  totalCount: number;
};

export type EventSlide<T extends ApiEvent> = {
  kind: 'event';
  key: string;
  event: T;
  position: number;
  total: number;
};

export type ClosingSlide = {
  kind: 'closing';
  key: string;
};

export type Slide<T extends ApiEvent = EventWithGroup> = ListSlide<T> | EventSlide<T> | ClosingSlide;

function parseRange(raw: string | null, { defaultValue, min, max }: RangeOption): number {
  if (raw === null) {
    return defaultValue;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    return defaultValue;
  }
  return Math.min(max, Math.max(min, parsed));
}

// 1 以上の整数でなければ、指定がないのと同じ(全件)にする。
function parseLimit(raw: string | null): number | null {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
}

function isAreaKey(value: string | null): value is AreaKey {
  return value !== null && (AREA_ORDER as string[]).includes(value);
}

export function parseSlidesOptions(params: URLSearchParams): SlidesOptions {
  // トップページと同じく group > keyword > area の優先順で、どれか 1 つだけ効かせる。
  const group = params.get('group') || null;
  const keyword = group ? null : params.get('keyword') || null;
  const rawArea = group || keyword ? null : params.get('area');
  return {
    intervalSeconds: parseRange(params.get('interval'), SLIDE_INTERVAL_SECONDS),
    limit: parseLimit(params.get('limit')),
    days: parseRange(params.get('days'), SLIDE_DAYS),
    group,
    keyword,
    area: isAreaKey(rawArea) ? rawArea : null,
  };
}

// スライドに載せるイベント。開催中のイベントは、投影している勉強会そのものが
// 先頭に来てしまうため載せず、まだ始まっていないものだけを近い順に並べる。
export function selectSlideEvents<T extends ApiEvent>(
  events: T[],
  now: Date,
  options: Pick<SlidesOptions, 'days' | 'group' | 'keyword' | 'area'>,
): T[] {
  const nowMs = now.getTime();
  const untilMs = nowMs + options.days * DAY_MS;
  const upcoming = events.filter((event) => {
    const startedAtMs = new Date(event.started_at).getTime();
    return isVisibleEvent(event)
      && event.open_status !== 'close'
      && startedAtMs > nowMs
      && startedAtMs <= untilMs;
  });
  const filtered = filterEventsByArea(
    filterEventsByKeyword(filterEventsByGroup(upcoming, options.group), options.keyword),
    options.area,
  );
  return [...filtered].sort(sortByStartedAtAsc);
}

// 一覧(5 件ずつ) → 1 件ずつ(近い順。limit があればその件数まで) → 締め、の順に並べる。
// 0 件でも一覧と締めは出す(一覧には「予定がない」ことを表示する)。
export function buildSlides<T extends ApiEvent>(events: T[], limit: number | null): Slide<T>[] {
  const pageCount = Math.max(1, Math.ceil(events.length / LIST_PAGE_SIZE));
  const listSlides: ListSlide<T>[] = Array.from({ length: pageCount }, (_, i) => ({
    kind: 'list',
    key: `list-${i + 1}`,
    events: events.slice(i * LIST_PAGE_SIZE, (i + 1) * LIST_PAGE_SIZE),
    page: i + 1,
    pageCount,
    totalCount: events.length,
  }));
  const featured = limit === null ? events : events.slice(0, limit);
  const eventSlides: EventSlide<T>[] = featured.map((event, i) => ({
    kind: 'event',
    key: `event-${event.uid}`,
    event,
    position: i + 1,
    total: featured.length,
  }));
  return [...listSlides, ...eventSlides, { kind: 'closing', key: 'closing' }];
}

const jstDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const jstPartsFormat = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
});

// 日本時間の暦日を UTC 0 時の時刻として返す(暦日どうしの差を日数で数えるため)。
function jstDayStart(date: Date): number {
  const [year, month, day] = jstDateFormat.format(date).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export type SlideDateParts = {
  month: number;
  day: number;
  weekday: string;
  time: string;
};

// 投影する PC のタイムゾーンに左右されないよう、日本時間で表す。
export function getSlideDateParts(iso: string): SlideDateParts {
  const parts = Object.fromEntries(
    jstPartsFormat.formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  );
  return {
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: parts.weekday,
    time: `${parts.hour}:${parts.minute}`,
  };
}

// 例: "13:30 – 17:00"。日をまたぐときは終わりにも日付を付ける("13:30 – 12月28日 10:00")。
// 終わりの日付も、上に大きく出す開催日と同じ「◯月◯日」の書き方にそろえる。
export function formatSlideTimeRange(startedAt: string, endedAt: string): string {
  const start = getSlideDateParts(startedAt);
  const end = getSlideDateParts(endedAt);
  const isSameDay = jstDayStart(new Date(startedAt)) === jstDayStart(new Date(endedAt));
  return `${start.time} – ${isSameDay ? '' : `${end.month}月${end.day}日 `}${end.time}`;
}

export type Countdown = {
  daysUntil: number;
  label: string;
  isSoon: boolean;
};

// 日本時間の暦日で数える(前日の 23:59 に見ても翌日のイベントは「明日」)。
export function getCountdown(startedAt: string, now: Date): Countdown {
  const daysUntil = Math.round((jstDayStart(new Date(startedAt)) - jstDayStart(now)) / DAY_MS);
  const label = daysUntil <= 0 ? '今日' : daysUntil === 1 ? '明日' : `あと${daysUntil}日`;
  return { daysUntil, label, isSoon: daysUntil <= SOON_DAYS };
}

const PHRASE_END = new Set(['。', '、', '！', '？', '!', '?']);

// 見出しを、改行してよい位置で区切る。空白(全角を含む)と、句読点・感嘆符・疑問符の後ろ。
// 区切ったかたまりの中では改行せず、1 行に入りきらないかたまりだけ、中を文節で折り返す
// (slides.css の .slides-phrase)。文節の推定(word-break: auto-phrase)や行の長さそろえ
// (text-wrap: balance)を見出し全体に効かせると、空白や句読点より不自然な位置で切れることがあるため。
// 戻り値の ' ' は、元の文章にあった空白(区切り)を表す。
export function splitHeadingPhrases(text: string): string[] {
  const tokens: string[] = [];
  let current = '';
  const flush = () => {
    if (current) {
      tokens.push(current);
      current = '';
    }
  };
  for (const char of text.trim()) {
    if (/\s/.test(char)) {
      flush();
      if (tokens.length > 0 && tokens[tokens.length - 1] !== ' ') {
        tokens.push(' ');
      }
      continue;
    }
    current += char;
    if (PHRASE_END.has(char)) {
      flush();
    }
  }
  flush();
  return tokens;
}

// 1 件スライドに出すキーワード。サイトのイベントカードと同じく先頭から 3 個まで
// (投影では「ほか◯個」を開いて見られないので、残りの数も出さない)。
export const SLIDE_KEYWORD_LIMIT = 3;

export function getSlideKeywords(event: Pick<ApiEvent, 'keywords'>): string[] {
  return (event.keywords ?? []).filter((keyword) => keyword.trim() !== '').slice(0, SLIDE_KEYWORD_LIMIT);
}

export type SlideTitleSize = 'normal' | 'long' | 'very-long';

export function getTitleSize(title: string): SlideTitleSize {
  const length = [...title].length;
  if (length > VERY_LONG_TITLE_LENGTH) {
    return 'very-long';
  }
  return length > LONG_TITLE_LENGTH ? 'long' : 'normal';
}

// 表示を試す画像の順番。イベント画像 → コミュニティのロゴ。読み込みに失敗したら次へ進む。
export function getSlideImageCandidates(event: EventWithGroup): string[] {
  const candidates = [event.image_url, event.group_image_url].filter(
    (url): url is string => typeof url === 'string' && url.length > 0,
  );
  return [...new Set(candidates)];
}

export type SlideVenue = {
  // 会場名に添える地名(県内は市町村名、県外は都道府県名)。添えないときは null。
  locality: string | null;
  name: string;
};

// 会場の表示。サイトのイベントカードと同じく、会場名の前に市町村名を添える(例: 甲府市 · 山梨県立図書館)。
// 会場名(会場名がなければ住所)にその地名が含まれているときは、重ねて書かない。
export function getSlideVenue(event: ApiEvent): SlideVenue | null {
  const place = event.place?.trim() || null;
  if (getEventArea(event) === 'online') {
    return { locality: null, name: place ?? 'オンライン' };
  }
  const name = place ?? (event.address?.trim() || null);
  if (!name) {
    return null;
  }
  const locality = getEventLocality(event);
  return { locality: locality && !name.includes(locality) ? locality : null, name };
}
