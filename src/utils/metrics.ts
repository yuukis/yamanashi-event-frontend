import { getMetricPage, METRIC_LINKS, METRIC_SURFACES, normalizeMetric, type MetricAction, type MetricFilterKind, type MetricLink, type MetricShareMethod, type MetricSurface } from './metricsCatalog';
import { SITE_URL } from './site';

// 使われ方の計測(#158)を送る。受け口は functions/api/metrics.ts。
// 個人に関わる情報は送らない。送るのは操作・場所と、イベントに関わる操作ではイベントの uid だけ
// (コミュニティは受け口が uid から引く)。
// 計測の失敗や遅れで、リンクや操作を妨げない(応答は待たず、例外も外に出さない)。

const METRICS_ENDPOINT = '/api/metrics';

// 本番のサイトでだけ送る。開発サーバーやプレビューの操作を、本番の数字に混ぜない。
// 自動で操作されているブラウザ(navigator.webdriver)からも送らない
function isMetricsEnabled(): boolean {
  return window.location.origin === new URL(SITE_URL).origin && !navigator.webdriver;
}

export function sendMetric(input: { action: MetricAction; place: string; eventUid?: string | null }): void {
  try {
    const metric = normalizeMetric(input);
    if (!metric || !isMetricsEnabled()) {
      return;
    }
    const body = JSON.stringify({ a: metric.action, p: metric.place, e: metric.eventUid ?? undefined });
    // リンクを押すとページを離れることがあるので、離れても届く方法で送る。
    // 文字列で送ると text/plain になり、どのブラウザでも送れる(受け口は JSON として読む)
    if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(METRICS_ENDPOINT, body)) {
      return;
    }
    void fetch(METRICS_ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch {
    // 計測できなくても何もしない
  }
}

// イベントに関わる操作を、いま開いているページを場所として送る(パネルや長押しメニューを開いたとき)
export function sendEventPageMetric(action: Extract<MetricAction, 'panel-open' | 'menu-open'>, event: { uid: string }): void {
  sendMetric({ action, place: getMetricPage(window.location.pathname), eventUid: event.uid });
}

export function sendOutboundMetric(surface: MetricSurface, link: MetricLink, event: { uid: string }): void {
  sendMetric({ action: 'outbound', place: `${surface}-${link}`, eventUid: event.uid });
}

// 星・シェア・地図・AI 要約を押したときに、押した要素を囲む面(metricSurfaceProps の印)を場所として送る。
// 面の印がないところ(受け取った名刺など)では送らない。シェアは「面-方法」を場所にする
export function sendSurfaceMetric(
  action: Extract<MetricAction, 'mark' | 'share' | 'map' | 'summary'>,
  target: EventTarget | null,
  shareMethod?: MetricShareMethod,
): void {
  try {
    const surface = target instanceof Element ? target.closest<HTMLElement>('[data-metric-surface]') : null;
    const surfaceName = surface?.dataset.metricSurface;
    const uid = surface?.dataset.metricEvent;
    if (!isOneOf(METRIC_SURFACES, surfaceName) || !uid) {
      return;
    }
    sendMetric({ action, place: shareMethod ? `${surfaceName}-${shareMethod}` : surfaceName, eventUid: uid });
  } catch {
    // 計測できなくても何もしない
  }
}

// 長押しメニューの星・シェア。メニューは画面の端に別に開くので、面を直接渡す
export function sendMenuMetric(action: Extract<MetricAction, 'mark' | 'share'>, event: { uid: string }, shareMethod?: MetricShareMethod): void {
  sendMetric({ action, place: shareMethod ? `menu-${shareMethod}` : 'menu', eventUid: event.uid });
}

export type EventViewSource = 'external' | 'widget' | 'site';

// イベントのページへの来かた。送るのは分類の名前だけで、直前のページの URL は送らない。
// - site: このサイトのほかのページから来た(画面を読み込み直さずに移ってきた場合も)
// - widget: ブログパーツ(/widget/…)から来た。ブログパーツはほかのサイトに埋め込まれていても、中身はこのサイトのページ。
//   このサイトの中で見せるプレビュー(withWidgetPreviewMark の印つき)から来たものは site にする
// - external: ほかのサイト(X・検索など)から来た、またはブックマークなどで直接開いた。
//   直前のページを送らない設定のブラウザも、ここに入る
export function getEventViewSource(isFirstPage: boolean, referrer: string = document.referrer): EventViewSource {
  if (!isFirstPage) {
    return 'site';
  }
  try {
    const url = new URL(referrer);
    if (url.origin !== window.location.origin) {
      return 'external';
    }
    return url.pathname.startsWith('/widget/') && !url.searchParams.has(WIDGET_PREVIEW_PARAM) ? 'widget' : 'site';
  } catch {
    return 'external';
  }
}

const WIDGET_PREVIEW_PARAM = 'preview';

// このサイトの中で見せるブログパーツのプレビューの URL に付ける印。
// プレビューから開いたイベントのページを、ほかのサイトに埋め込まれたブログパーツから来たものと分ける
export function withWidgetPreviewMark(path: string): string {
  const url = new URL(path, window.location.origin);
  url.searchParams.set(WIDGET_PREVIEW_PARAM, '1');
  return `${url.pathname}${url.search}${url.hash}`;
}

// 画面が「戻る・進む」や再読み込みで開かれたか。そのときの直前のページは、最初に来たときのものなので使わない
function isRevisitNavigation(): boolean {
  try {
    const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return entry?.type === 'back_forward' || entry?.type === 'reload';
  } catch {
    return false;
  }
}

// 画面を読み込んで最初のページを、もう数えたか、離れたか。
// react-router は、「戻る」で最初の画面に戻ったときも location.key を 'default' にするので、
// 直前のページで分けるのは、最初のページの最初の1回だけにする(そのあとはサイトの中での移動)
let isFirstPageOver = false;

// 最初のページを離れたときに呼ぶ(読み込み中に離れて数えなかった場合も、最初の1回は終わりにする)
export function endFirstPageForMetrics(): void {
  isFirstPageOver = true;
}

// イベントのページを表示したとき。isFirstPage は、画面を読み込んで最初に表示したページか
export function sendEventViewMetric(event: { uid: string }, isFirstPage: boolean): void {
  try {
    const source = getEventViewSource(isFirstPage && !isFirstPageOver && !isRevisitNavigation());
    isFirstPageOver = true;
    sendMetric({ action: 'event-view', place: source, eventUid: event.uid });
  } catch {
    // 計測できなくても何もしない
  }
}

// 絞り込んだとき(外したときは送らない)
export function sendFilterMetric(page: 'top' | 'year', kind: MetricFilterKind): void {
  sendMetric({ action: 'filter', place: `${page}-${kind}` });
}

// 元ページへのリンクに付ける印。リンクに data-metric-link を、それを囲む面(カード、パネル、
// イベントのページ)に data-metric-surface とイベントの uid を付けておくと、
// installOutboundLinkMetrics が押されたときに数える。
export function metricLinkProps(link: MetricLink): { 'data-metric-link': MetricLink } {
  return { 'data-metric-link': link };
}

export function metricSurfaceProps(surface: MetricSurface, event: { uid: string }) {
  return {
    'data-metric-surface': surface,
    'data-metric-event': event.uid,
  };
}

function isOneOf<T extends string>(list: readonly T[], value: string | undefined): value is T {
  return value !== undefined && (list as readonly string[]).includes(value);
}

function handleLinkActivation(e: MouseEvent): void {
  // 左クリック(Ctrl・Shift 付き、キーボードの Enter も click になる)と、中クリック
  // 中クリックは auxclick で数える。古いブラウザは中クリックでも document に click を送るので、
  // click は左ボタン(キーボードの Enter も 0)だけにして、二重に数えない
  if (e.type === 'auxclick' ? e.button !== 1 : e.button !== 0) {
    return;
  }
  const target = e.target;
  if (!(target instanceof Element)) {
    return;
  }
  const link = target.closest<HTMLElement>('[data-metric-link]');
  const surface = link?.closest<HTMLElement>('[data-metric-surface]');
  const linkName = link?.dataset.metricLink;
  const surfaceName = surface?.dataset.metricSurface;
  const uid = surface?.dataset.metricEvent;
  if (!isOneOf(METRIC_LINKS, linkName) || !isOneOf(METRIC_SURFACES, surfaceName) || !uid) {
    return;
  }
  sendOutboundMetric(surfaceName, linkName, { uid });
}

// 元ページへのリンクを、ページ全体で1か所で数える。部品ごとに onClick を付けずに済み、
// 中クリックやキーボードで開いた場合も同じように数えられる。
// 部品が伝播を止めても数えられるよう、捕捉の段階で受ける。右クリックのメニューから開いた場合は数えられない。
export function installOutboundLinkMetrics(root: Document = document): () => void {
  root.addEventListener('click', handleLinkActivation, true);
  root.addEventListener('auxclick', handleLinkActivation, true);
  return () => {
    root.removeEventListener('click', handleLinkActivation, true);
    root.removeEventListener('auxclick', handleLinkActivation, true);
  };
}
