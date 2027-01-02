// 使われ方の計測(#158)で記録してよい「操作」と「場所」の一覧。
// 受け口(shared/metrics.ts)は、ここにない名前を断る。名前を足すときは、
// 結果を見て何を変えるかを言えるものだけにする。
// 記録は管理用ダッシュボード(yamanashi-event-admin)が読むので、名前を変えたり消したりするときは
// そちらの集計も合わせて直す(docs/metrics.ja.md)。

// 元ページへのリンクが置かれている面
export const METRIC_SURFACES = [
  'card', // 一覧のカード
  'panel', // 詳細パネル
  'event', // イベントのページ(/event/…)
  'menu', // カードの長押しメニュー
] as const;

// 面の中の、どのリンクか
export const METRIC_LINKS = [
  'direct', // カードの「イベントページ」(パネルを開かずに直接行く)
  'button', // 「詳細・申し込みへ」のボタン、長押しメニューの同じ項目
  'image', // イベントの画像
  'more', // 説明の抜粋の「続きを読む」
  'summary', // AI 要約の「元のページ」
  'source', // 「情報元: connpass」のロゴ
] as const;

// 操作したときに開いていたページ。一覧のどこから開いたかを分けるのに使う
export const METRIC_PAGES = [
  'top',
  'year',
  'groups',
  'group',
  'search',
  'event',
  'other',
] as const;

export type MetricSurface = typeof METRIC_SURFACES[number];
export type MetricLink = typeof METRIC_LINKS[number];
export type MetricPage = typeof METRIC_PAGES[number];

// 元ページへのリンクが実際にある「面-リンク」の組み合わせ。画面にない組み合わせは受けない
const OUTBOUND_PLACES = [
  'card-direct',
  'panel-button',
  'panel-image',
  'panel-more',
  'panel-summary',
  'panel-source',
  'event-button',
  'event-image',
  'event-more',
  'event-summary',
  'event-source',
  'menu-button',
] as const satisfies readonly `${MetricSurface}-${MetricLink}`[];

// 星・シェア・地図・AI 要約を押せる面。長押しメニューは星とシェアだけ
const MARK_PLACES = ['card', 'panel', 'event', 'menu'] as const satisfies readonly MetricSurface[];
const DETAIL_PLACES = ['panel', 'event'] as const satisfies readonly MetricSurface[];

// シェアの方法
export const METRIC_SHARE_METHODS = [
  'native', // 端末の共有画面
  'x', // X(Twitter)
  'copy', // リンクをコピー
] as const;
export type MetricShareMethod = typeof METRIC_SHARE_METHODS[number];
const SHARE_PLACES = (['panel', 'event', 'menu'] as const).flatMap((surface) => METRIC_SHARE_METHODS.map((method) => `${surface}-${method}` as const));

// 絞り込み。ページ(トップ・年のページ)と、何で絞り込んだか
export const METRIC_FILTER_KINDS = ['group', 'keyword', 'area', 'marked'] as const;
export type MetricFilterKind = typeof METRIC_FILTER_KINDS[number];
const FILTER_PAGES = ['top', 'year'] as const satisfies readonly MetricPage[];
const FILTER_PLACES = FILTER_PAGES.flatMap((page) => METRIC_FILTER_KINDS.map((kind) => `${page}-${kind}` as const));

// 操作ごとの、記録してよい場所。withEvent はイベントに関わる操作で、イベントの uid を必ず添える。
// コミュニティの key は送らせず、受け口が実在するイベントの一覧から引く(shared/metrics.ts)。
export const METRIC_ACTIONS = {
  // 元ページへ移った。場所は「面-リンク」(例: panel-button)
  outbound: { places: OUTBOUND_PLACES, withEvent: true },
  // 詳細パネルを開いた。場所は開いていたページ
  'panel-open': { places: METRIC_PAGES, withEvent: true },
  // 長押しメニューを開いた。場所は開いていたページ
  'menu-open': { places: METRIC_PAGES, withEvent: true },
  // 星を付けた(外したときは数えない)。場所は押した面
  mark: { places: MARK_PLACES, withEvent: true },
  // シェアした。場所は「面-方法」(例: panel-x)
  share: { places: SHARE_PLACES, withEvent: true },
  // 「地図で見る」を押した。場所は押した面
  map: { places: DETAIL_PLACES, withEvent: true },
  // 「AIで要約」を押した。場所は押した面
  summary: { places: DETAIL_PLACES, withEvent: true },
  // イベントのページ(/event/…)を表示した。場所は来かた(getEventViewSource)
  'event-view': { places: ['external', 'widget', 'site'], withEvent: true },
  // 絞り込んだ(外したときは数えない)。場所は「ページ-種類」(例: top-group)
  filter: { places: FILTER_PLACES, withEvent: false },
  // カレンダー。ヘッダーのカレンダーを開いた・日付を押した・外部カレンダーへの登録を開いた、トップの横の欄の日付を押した
  calendar: { places: ['header-open', 'header-day', 'header-ical', 'sidebar-day'], withEvent: false },
  // 新着のお知らせ(ベル)を開いた、通知をオンにした
  notify: { places: ['open', 'enable'], withEvent: false },
} as const satisfies Record<string, { places: readonly string[]; withEvent: boolean }>;

export type MetricAction = keyof typeof METRIC_ACTIONS;

export type Metric = {
  action: MetricAction;
  place: string;
  // イベントに関わる操作だけ。それ以外では null
  eventUid: string | null;
};

// 形だけの確かめ。実在するかは受け口が一覧で確かめる
const EVENT_UID_PATTERN = /^[\x21-\x7e]{1,200}$/;

export function isMetricAction(value: unknown): value is MetricAction {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(METRIC_ACTIONS, value);
}

// 一覧にある操作と場所か。イベントに関わる操作で uid がないものは断り、関わらない操作では uid を捨てる。
export function normalizeMetric(input: { action: unknown; place: unknown; eventUid?: unknown }): Metric | null {
  const { action, place } = input;
  if (!isMetricAction(action) || typeof place !== 'string') {
    return null;
  }
  const spec = METRIC_ACTIONS[action];
  if (!(spec.places as readonly string[]).includes(place)) {
    return null;
  }
  if (!spec.withEvent) {
    return { action, place, eventUid: null };
  }
  if (typeof input.eventUid !== 'string' || !EVENT_UID_PATTERN.test(input.eventUid)) {
    return null;
  }
  return { action, place, eventUid: input.eventUid };
}

// 開いているページの種類。パスの形だけで決める(ルートの定義は src/main.tsx)。
export function getMetricPage(pathname: string): MetricPage {
  if (pathname === '/') {
    return 'top';
  }
  if (/^\/events\/\d{4}\/?$/.test(pathname)) {
    return 'year';
  }
  if (/^\/groups\/?$/.test(pathname)) {
    return 'groups';
  }
  if (/^\/groups\/[^/]+\/?$/.test(pathname)) {
    return 'group';
  }
  if (/^\/search\/?$/.test(pathname)) {
    return 'search';
  }
  if (/^\/event\/[^/]+\/?$/.test(pathname)) {
    return 'event';
  }
  return 'other';
}
