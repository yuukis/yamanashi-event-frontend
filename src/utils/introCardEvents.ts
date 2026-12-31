// 引き継ぎで名刺を取り込んだことを、同じページの中の画面に知らせる合図。
// 名刺を開いたときに一度だけ読む画面(トップのバナーなど)が、読み直すのに使う。
// 別のタブには届かない(別のタブは storage イベントで気付く)
const INTRO_CARDS_CHANGED_EVENT = 'yamanashi-event-hub:intro-cards-changed';

export function notifyIntroCardsChanged(): void {
  window.dispatchEvent(new Event(INTRO_CARDS_CHANGED_EVENT));
}

export function subscribeIntroCardsChanged(listener: () => void): () => void {
  window.addEventListener(INTRO_CARDS_CHANGED_EVENT, listener);
  return () => window.removeEventListener(INTRO_CARDS_CHANGED_EVENT, listener);
}
