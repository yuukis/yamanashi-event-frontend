// 詳細パネルを開いているイベント。ページに1つだけ開くため、カードごとではなく
// ここで持つ。別のカードを押すと、開いたまま中身が切り替わる。
type Listener = () => void;

const HISTORY_KEY = 'eventDetailUid';

function readUidFromHistory(): string | null {
  const uid = window.history.state?.[HISTORY_KEY];
  return typeof uid === 'string' ? uid : null;
}

// スマホで開いたままコミュニティのページなどへ移り、戻ってきたときは開いた状態に戻す
let openUid: string | null = readUidFromHistory();
let isSwitched = false;
const listeners = new Set<Listener>();

function setOpenUid(uid: string | null): void {
  if (openUid === uid) {
    return;
  }
  isSwitched = openUid !== null && uid !== null;
  openUid = uid;
  listeners.forEach((listener) => listener());
}

window.addEventListener('popstate', () => setOpenUid(readUidFromHistory()));

export function subscribeEventDetail(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOpenEventDetailUid(): string | null {
  return openUid;
}

// 別のイベントから切り替えて開いたか。切り替えではパネルを滑り込ませない。
export function isEventDetailSwitched(): boolean {
  return isSwitched;
}

// withHistory: 画面を覆うシートの表示では履歴を1つ積み、端末の「戻る」で
// ページを離れずにパネルだけを閉じられるようにする。
export function openEventDetail(uid: string, { withHistory }: { withHistory: boolean }): void {
  if (withHistory && readUidFromHistory() !== uid) {
    // React Router が history.state に持たせている idx/key を引き継ぐ(hashScroll.ts と同じ理由)
    window.history.pushState({ ...window.history.state, [HISTORY_KEY]: uid }, '');
  }
  setOpenUid(uid);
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
