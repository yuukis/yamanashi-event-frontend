// もらったカードのアイコンの画像(Issue #224)。1枚 10KB ほどあり、200枚を localStorage に入れると
// ★などとあわせて容量の上限(ふつう 5MB)に近づくので、画像だけ IndexedDB に置く。カードのコードで引く。
// 使えないとき(プライベートブラウズなど)や失敗したときは、画像なし(頭文字)として続ける。

import { isValidAvatarDataUrl } from './avatarImage';

const DB_NAME = 'yamanashi-event-hub';
const DB_VERSION = 1;
const STORE_NAME = 'received-card-avatars';

// 一部のブラウザでは、開く・消す処理が成功も失敗も知らせないまま止まることがある。
// ほかのタブ(古い版など)が開いたままで、消す処理が待ちになっているときも同じ。
// 待ちきれないときは画像なしで続ける
export const AVATAR_DB_TIMEOUT_MS = 2000;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) {
    return dbPromise;
  }
  const opening = new Promise<IDBDatabase | null>((resolveOnce) => {
    let isSettled = false;
    const resolve = (db: IDBDatabase | null) => {
      if (isSettled) {
        // 待ちきれずに諦めたあとで開けたものは、使わずに閉じる
        db?.close();
        return;
      }
      isSettled = true;
      window.clearTimeout(timeoutId);
      resolveOnce(db);
    };
    const timeoutId = window.setTimeout(() => {
      resolve(null);
      // 次に使うときに開き直す
      if (dbPromise === opening) {
        dbPromise = null;
      }
    }, AVATAR_DB_TIMEOUT_MS);
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        // ほかのタブが置き場所を消そうとしたら、すぐ閉じて譲る(開いたままだと消せずに待ち続ける)。
        // 次に使うときは開き直す
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  dbPromise = opening;
  return opening;
}

// 取引を1つ開いて action を流し、終わったら action が返した関数で結果を作る。失敗したら null
function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => () => T): Promise<T | null> {
  return openDb().then((db) => new Promise<T | null>((resolve) => {
    if (!db) {
      resolve(null);
      return;
    }
    try {
      const transaction = db.transaction(STORE_NAME, mode);
      const result = action(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(result());
      transaction.onerror = () => resolve(null);
      transaction.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

// key はもらったカードの鍵(receivedCardKey: 日付＋コード)
export async function putReceivedAvatar(key: string, dataUrl: string): Promise<void> {
  await run('readwrite', (store) => {
    store.put(dataUrl, key);
    return () => undefined;
  });
}

export async function getReceivedAvatars(keys: string[]): Promise<Map<string, string>> {
  const avatars = new Map<string, string>();
  await run('readonly', (store) => {
    keys.forEach((key) => {
      const request = store.get(key);
      request.onsuccess = () => {
        if (isValidAvatarDataUrl(request.result)) {
          avatars.set(key, request.result);
        }
      };
    });
    return () => undefined;
  });
  return avatars;
}

// もらったカードの一覧から消えたカード(消したもの・200枚を超えて消えたもの)の画像を消す
export async function pruneReceivedAvatars(keepKeys: string[]): Promise<void> {
  const keep = new Set(keepKeys);
  await run('readwrite', (store) => {
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        return;
      }
      if (typeof cursor.key !== 'string' || !keep.has(cursor.key)) {
        cursor.delete();
      }
      cursor.continue();
    };
    return () => undefined;
  });
}

// 端末の記録をすべて消すとき(/sync)に、画像の置き場所ごと消す。
// この画面で開いたままの接続があると消せないので、先に閉じる。
// ほかのタブが開いていると(blocked)、それが閉じたときに消える
export async function deleteReceivedAvatarDb(): Promise<void> {
  const db = dbPromise ? await dbPromise : null;
  db?.close();
  dbPromise = null;
  await new Promise<void>((resolve) => {
    // 消す処理が知らせないまま止まっても、呼んだ側(読み込み直し)を待たせない
    const timeoutId = window.setTimeout(resolve, AVATAR_DB_TIMEOUT_MS);
    if (typeof indexedDB === 'undefined') {
      window.clearTimeout(timeoutId);
      resolve();
      return;
    }
    try {
      const request = indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}
