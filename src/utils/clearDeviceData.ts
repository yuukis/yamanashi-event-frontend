import { deleteReceivedAvatarDb } from './receivedAvatarStore';
import { NEW_EVENT_TRACKING_STORAGE_KEY } from './newEventTrackingStore';

// このサイトが端末に残す記録(★・名刺・もらった名刺・通知の既読・年まとめの設定など)の鍵は、みなこの頭で始まる
const STORAGE_PREFIX = 'yamanashi-event-hub.';

// 消したあとに読み込み直した画面で「消しました」と知らせるための印(sessionStorage)
const CLEARED_FLAG_KEY = `${STORAGE_PREFIX}device-cleared`;

// ほかのタブへ「消した」と伝える合図(localStorage)。書いてすぐ消すので残らない。
// ほかのタブは★などを画面の中で覚えていて、次に保存するときに消した記録を書き戻してしまう
const CLEARED_SIGNAL_KEY = `${STORAGE_PREFIX}device-cleared-signal`;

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

// ignoredKeys のほかに消すものがあるか。通知の既読はページを開くたびに作り直されるので数えない。
// ★や名刺は、すべて外しても空の記録が残るので、呼んだ側で中身を見て数え、ここでは ignoredKeys に入れる
export function hasDeviceDataBesides(ignoredKeys: readonly string[]): boolean {
  const ignored = new Set([...ignoredKeys, NEW_EVENT_TRACKING_STORAGE_KEY]);
  try {
    return keysWithPrefix(window.localStorage).some((key) => !ignored.has(key));
  } catch {
    return false;
  }
}

// 端末に残した記録をすべて消す。画面の中で覚えている値も古くなるので、呼んだ側で読み込み直す
export async function clearDeviceData(): Promise<void> {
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
  await deleteReceivedAvatarDb();
  try {
    window.sessionStorage.setItem(CLEARED_FLAG_KEY, '1');
  } catch {
    // 知らせが出ないだけ
  }
}

// 消したあとの読み込み直しかを返し、印は消す(一度だけ知らせる)
export function takeDeviceClearedFlag(): boolean {
  try {
    const isCleared = window.sessionStorage.getItem(CLEARED_FLAG_KEY) !== null;
    window.sessionStorage.removeItem(CLEARED_FLAG_KEY);
    return isCleared;
  } catch {
    return false;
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
