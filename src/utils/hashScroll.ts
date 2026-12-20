// トップで移動先がまだ描画されていない(「最近開催されたイベント」が
// 畳まれている等)ときに投げるイベント。トップが受け取って一覧を開き、
// 描画後に改めて移動する。detail はアンカーID。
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

const EVENT_ANCHOR_PREFIX = 'event-';
const DATE_ANCHOR_PREFIX = 'date-';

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
    } else if (id.startsWith(DATE_ANCHOR_PREFIX)) {
      const dateKey = id.slice(DATE_ANCHOR_PREFIX.length);
      if (/^\d{8}$/.test(dateKey)) {
        document.querySelectorAll<HTMLElement>(`[data-event-date="${dateKey}"]`).forEach(highlightCard);
      }
    }
  }
}

function highlightCard(card: HTMLElement): void {
  card.dispatchEvent(new CustomEvent(EVENT_CARD_HIGHLIGHT_EVENT));
}
