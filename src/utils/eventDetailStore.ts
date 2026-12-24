// 詳細パネルを開いているイベント。ページに1つだけ開くため、カードごとではなく
// ここで持つ。別のカードを押すと、開いたまま中身が切り替わる。
type Listener = () => void;

// カード1枚ごとの目印。同じイベントのカードが同時に2枚あることがあるため、uid とは別に持つ。
export type EventCardToken = symbol;

const HISTORY_KEY = 'eventDetailUid';

function readUidFromHistory(): string | null {
  const uid = window.history.state?.[HISTORY_KEY];
  return typeof uid === 'string' ? uid : null;
}

function clearHistoryMark(): void {
  if (readUidFromHistory() !== null) {
    window.history.replaceState({ ...window.history.state, [HISTORY_KEY]: undefined }, '');
  }
}

// シートを開いたままコミュニティのページなどへ移り、戻ってきたときは開いた状態に戻す
let openUid: string | null = readUidFromHistory();
let isSwitched = false;
const listeners = new Set<Listener>();
// 画面にあるカード。終了時刻を過ぎて「開催予定」から「過去」の一覧へ移るときなどは、
// 消えていくカードと新しいカードがしばらく両方ある。パネルは最後に加わったカードが描く。
const cards = new Map<string, EventCardToken[]>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function setOpenUid(uid: string | null): void {
  if (openUid === uid) {
    return;
  }
  isSwitched = openUid !== null && uid !== null;
  openUid = uid;
  notify();
}

window.addEventListener('popstate', () => {
  const uid = readUidFromHistory();
  setOpenUid(uid !== null && cards.has(uid) ? uid : null);
});

export function subscribeEventDetail(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOpenEventDetailUid(): string | null {
  return openUid;
}

export function isEventDetailOpenOn(uid: string, token: EventCardToken): boolean {
  return openUid === uid && cards.get(uid)?.slice(-1)[0] === token;
}

// 別のイベントから切り替えて開いたか。切り替えではパネルを滑り込ませない。
export function isEventDetailSwitched(): boolean {
  return isSwitched;
}

export function registerEventCard(uid: string, token: EventCardToken): () => void {
  const existing = cards.get(uid) ?? [];
  if (openUid === uid && existing.length > 0) {
    // 開いているイベントのカードが入れ替わるだけなので、開き直したようには見せない
    isSwitched = true;
  }
  cards.set(uid, [...existing, token]);
  notify();

  return () => {
    const rest = (cards.get(uid) ?? []).filter((other) => other !== token);
    if (rest.length > 0) {
      cards.set(uid, rest);
    } else {
      cards.delete(uid);
    }
    notify();
    // 絞り込みなどでカードがなくなったら閉じる。残すと、絞り込みを解いたときに勝手に開く。
    // 一覧の間の移動や StrictMode の付け直しでは閉じないよう、少し待って確かめる。
    setTimeout(() => {
      if (!cards.has(uid)) {
        closeEventDetail(uid);
      }
    });
  };
}

// カードが画面になければ開かず false を返す。開いたことにすると、絞り込みを解くなどして
// カードが現れたときに突然開く。
export function openEventDetail(uid: string): boolean {
  if (!cards.has(uid)) {
    return false;
  }
  setOpenUid(uid);
  return true;
}

export function closeEventDetail(uid: string): void {
  if (openUid !== uid) {
    return;
  }
  setOpenUid(null);
  if (readUidFromHistory() === uid) {
    window.history.back();
  }
}

// 画面を覆うシートでは履歴を1つ積み、端末の「戻る」でページを離れずにシートだけを
// 閉じられるようにする。横のパネルでは積まない。画面の回転などで切り替わったときも呼ぶ。
export function syncEventDetailHistory(uid: string, isSheet: boolean): void {
  if (!isSheet) {
    clearHistoryMark();
    return;
  }
  if (readUidFromHistory() !== uid) {
    // React Router が history.state に持たせている idx/key を引き継ぐ(hashScroll.ts と同じ理由)
    window.history.pushState({ ...window.history.state, [HISTORY_KEY]: uid }, '');
  }
}

// ページに戻ってきたとき、開いていたイベントのカードが一覧になければ(畳まれた・まだ
// 読み込んでいないなど)、開いていたことを忘れる。残すと、あとで一覧を広げたときに突然開く。
// 一覧を描画し終えてから呼ぶ。
export function forgetEventDetailWithoutCard(): void {
  if (openUid !== null && !cards.has(openUid)) {
    setOpenUid(null);
    clearHistoryMark();
  }
}
