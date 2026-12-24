import { forgetEventDetailWithoutCard } from './eventDetailStore';

// トップで移動先がまだ描画されていない(「最近開催されたイベント」が
// 畳まれている等)ときに投げるイベント。トップが受け取って一覧を開き、
// 描画後に改めて移動する。コミュニティのページも、共有リンクのイベントを
// まだ読み込んでいないときに受け取る。detail はアンカーID。
export const ANCHOR_NOT_RENDERED_EVENT = 'anchor-not-rendered';

export function jumpToAnchor(anchorId: string): void {
  if (window.location.pathname === '/') {
    jumpToAnchorInPage(anchorId);
    if (!document.getElementById(anchorId)) {
      window.dispatchEvent(new CustomEvent<string>(ANCHOR_NOT_RENDERED_EVENT, { detail: anchorId }));
    }
    return;
  }

  window.open(`/#${encodeURIComponent(anchorId)}`, '_self');
}

// 今いるページ内のアンカーへ移動する。
export function jumpToAnchorInPage(anchorId: string): void {
  // location.hash への代入は履歴を積んでしまうためreplaceStateを使う。
  // 第1引数にnullを渡すとReact Routerがhistory.stateに持たせている
  // idx/key等が消えPOPナビゲーションが壊れるため、既存stateを引き継ぐ。
  window.history.replaceState(window.history.state, '', `#${encodeURIComponent(anchorId)}`);
  window.requestAnimationFrame(scrollToCurrentHash);
}

export const EVENT_CARD_HIGHLIGHT_EVENT = 'event-card-highlight';

// 共有リンクで開かれたイベントのカードに、詳細パネルを開くよう伝えるイベント。
export const EVENT_CARD_OPEN_EVENT = 'event-card-open';

const EVENT_ANCHOR_PREFIX = 'event-';
const DATE_ANCHOR_PREFIX = 'date-';

// 外から共有リンクで来たときのアンカーID。カレンダーや通知からの移動(jumpToAnchor)も
// 別のページからだと同じ URL を開くため、サイト内から来たときは除く。再読み込みや
// 「戻る」で、閉じたパネルが開き直さないよう、新しく開いたときだけにする。
function readSharedAnchorId(): string | null {
  const id = window.location.hash.slice(1);
  const [navigation] = performance.getEntriesByType?.('navigation') ?? [];
  const isNewVisit = !navigation || (navigation as PerformanceNavigationTiming).type === 'navigate';
  const isFromInside = document.referrer.startsWith(`${window.location.origin}/`);
  return id.startsWith(EVENT_ANCHOR_PREFIX) && isNewVisit && !isFromInside ? id : null;
}

let sharedAnchorId = readSharedAnchorId();
let hasRequestedSharedAnchor = false;

// 一覧を描画し終えたあとに呼ぶ。URL のアンカーへ移動し、開いていた詳細パネルの後始末をする。
export function settleAfterListRendered(): void {
  forgetEventDetailWithoutCard();
  scrollToCurrentHash();
}

export function scrollToCurrentHash() {
  const hash = window.location.hash;

  if (!hash) {
    return;
  }

  const id = decodeURIComponent(hash.slice(1));
  const target = document.getElementById(id);

  if (target) {
    window.dispatchEvent(new Event('site-header-show'));
    target.scrollIntoView();
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('site-header-show'));
    });
    window.setTimeout(() => {
      window.dispatchEvent(new Event('site-header-show'));
    }, 120);

    if (id.startsWith(EVENT_ANCHOR_PREFIX)) {
      const card = target.closest<HTMLElement>('[data-event-card]') ?? target;
      highlightCard(card);
      if (id === sharedAnchorId) {
        sharedAnchorId = null;
        card.dispatchEvent(new CustomEvent(EVENT_CARD_OPEN_EVENT));
      }
    } else if (id.startsWith(DATE_ANCHOR_PREFIX)) {
      const dateKey = id.slice(DATE_ANCHOR_PREFIX.length);
      if (/^\d{8}$/.test(dateKey)) {
        document.querySelectorAll<HTMLElement>(`[data-event-date="${dateKey}"]`).forEach(highlightCard);
      }
    }
  } else if (id === sharedAnchorId && !hasRequestedSharedAnchor) {
    // トップには畳まれた一覧を開いてもらい、コミュニティのページにはまだ読み込んでいない
    // 過去のイベントを読み込んでもらう。それでも見つからないときに繰り返さないよう、頼むのは一度だけにする。
    hasRequestedSharedAnchor = true;
    window.dispatchEvent(new CustomEvent<string>(ANCHOR_NOT_RENDERED_EVENT, { detail: id }));
  }
}

function highlightCard(card: HTMLElement): void {
  card.dispatchEvent(new CustomEvent(EVENT_CARD_HIGHLIGHT_EVENT));
}
