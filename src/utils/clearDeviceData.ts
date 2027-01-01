import { deleteReceivedAvatarDb } from './receivedAvatarStore';
import { NEW_EVENT_TRACKING_STORAGE_KEY } from './newEventTrackingStore';

// このサイトが端末に残す記録(★・名刺・もらった名刺・通知の既読・年まとめの設定など)の鍵は、みなこの頭で始まる
const STORAGE_PREFIX = 'yamanashi-event-hub.';

// 消したあとに読み込み直した画面で「消しました」と知らせるための印(sessionStorage)
const CLEARED_FLAG_KEY = `${STORAGE_PREFIX}device-cleared`;

// ほかのタブへ「消した」と伝える合図(localStorage)。書いてすぐ消すので残らない。
// ほかのタブは★などを画面の中で覚えていて、次に保存するときに消した記録を書き戻してしまう
const CLEARED_SIGNAL_KEY = `${STORAGE_PREFIX}device-cleared-signal`;

// もらった名刺の画像を消しきれなかった印(localStorage)。残っているあいだは「すべて消す」を押せるままにし、
// もう一度押すとやり直す
const AVATARS_LEFT_KEY = `${STORAGE_PREFIX}avatars-left`;

export type DeviceClearedResult = 'done' | 'avatarsLeft';

function keysWithPrefix(storage: Storage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) {
      keys.push(key);
    }
  }
  return keys;
}

// 空の入れ物だけの記録か(★をすべて外した・もらった名刺をすべて消した・年まとめの除外を戻した、など)。
// version のほかの項目が、みな空の配列か空のオブジェクトなら空とみなす。読めない記録は空とみなさない
function isEmptyRecord(raw: string): boolean {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return false;
    }
    return Object.entries(parsed).every(([key, value]) => key === 'version'
      || (Array.isArray(value) && value.length === 0)
      || (typeof value === 'object' && value !== null && Object.keys(value).length === 0));
  } catch {
    return false;
  }
}

// 消すものがあるか。localStorage と sessionStorage の、このサイトの記録で、空でない中身のものを数える。
// 通知の既読はページを開くたびに作り直され、消したあとの知らせの印はすぐ消えるので数えない。
// IndexedDB の画像は、もらった名刺を消すと一緒に片付くので見ない
export function hasDeviceData(): boolean {
  const ignored = new Set([NEW_EVENT_TRACKING_STORAGE_KEY, CLEARED_FLAG_KEY]);
  return [() => window.localStorage, () => window.sessionStorage].some((getStorage) => {
    try {
      const storage = getStorage();
      return keysWithPrefix(storage).some((key) => {
        if (ignored.has(key)) {
          return false;
        }
        const raw = storage.getItem(key);
        return raw !== null && !isEmptyRecord(raw);
      });
    } catch {
      return false;
    }
  });
}

// 端末に残した記録をすべて消す。画面の中で覚えている値も古くなるので、呼んだ側で読み込み直す
export async function clearDeviceData(): Promise<DeviceClearedResult> {
  for (const getStorage of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      // 設定で禁止されていると、読むだけでも失敗する
      const storage = getStorage();
      keysWithPrefix(storage).forEach((key) => storage.removeItem(key));
    } catch {
      // 使えないストレージには何も残っていない
    }
  }
  try {
    window.localStorage.setItem(CLEARED_SIGNAL_KEY, String(Date.now()));
    window.localStorage.removeItem(CLEARED_SIGNAL_KEY);
  } catch {
    // ほかのタブには伝わらない
  }
  const result: DeviceClearedResult = await deleteReceivedAvatarDb() ? 'done' : 'avatarsLeft';
  try {
    if (result === 'avatarsLeft') {
      window.localStorage.setItem(AVATARS_LEFT_KEY, '1');
    }
  } catch {
    // 押せるままにはならないが、知らせは出る
  }
  try {
    window.sessionStorage.setItem(CLEARED_FLAG_KEY, result);
  } catch {
    // 知らせが出ないだけ
  }
  return result;
}

// 消したあとの読み込み直しなら、消しきれたかを返し、印は消す(一度だけ知らせる)
export function takeDeviceClearedFlag(): DeviceClearedResult | null {
  try {
    const flag = window.sessionStorage.getItem(CLEARED_FLAG_KEY);
    window.sessionStorage.removeItem(CLEARED_FLAG_KEY);
    return flag === 'done' || flag === 'avatarsLeft' ? flag : null;
  } catch {
    return null;
  }
}

// ほかのタブで消されたら、このタブも読み込み直して、覚えていた記録を捨てる。起動時に一度だけ呼ぶ
export function reloadWhenClearedElsewhere(): void {
  window.addEventListener('storage', (e) => {
    if (e.key === CLEARED_SIGNAL_KEY && e.newValue !== null) {
      window.location.reload();
    }
  });
}
