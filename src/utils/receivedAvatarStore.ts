// もらったカードのアイコンの画像(Issue #224)。1枚 10KB ほどあり、200枚を localStorage に入れると
// ★などとあわせて容量の上限(ふつう 5MB)に近づくので、画像だけ IndexedDB に置く。カードのコードで引く。
// 使えないとき(プライベートブラウズなど)や失敗したときは、画像なし(頭文字)として続ける。

import { isValidAvatarDataUrl } from './avatarImage';

const DB_NAME = 'yamanashi-event-hub';
const DB_VERSION = 1;
const STORE_NAME = 'received-card-avatars';

// 一部のブラウザでは、開く・消す処理が成功も失敗も知らせないまま止まることがある。
// ほかのタブ(古い版など)が開いたままで、消す処理が待ちになっているときも同じ。
// 待たれると画面が止まる所(読む・消す)だけ、待ちきれないときは先へ進む。
// 書き込みと片付けは、開き終わるまで待つ(諦めると受け取った名刺の画像が捨てられてしまう)
export const AVATAR_READ_TIMEOUT_MS = 5000;
export const AVATAR_DELETE_TIMEOUT_MS = 2000;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timeoutId = window.setTimeout(() => resolve(fallback), ms);
    promise.then((value) => {
      window.clearTimeout(timeoutId);
      resolve(value);
    }, () => {
      window.clearTimeout(timeoutId);
      resolve(fallback);
    });
  });
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) {
    return dbPromise;
  }
  dbPromise = new Promise((resolve) => {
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
  return dbPromise;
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

// waitForAll: 上限なしで読み終わるまで待つ。引き継ぎで送る中身を作るときに使う
// (黙って画像なしで送ると、送ったあとに元の端末で消したとき画像がどこにも残らない)
export async function getReceivedAvatars(keys: string[], { waitForAll = false }: { waitForAll?: boolean } = {}): Promise<Map<string, string>> {
  const avatars = new Map<string, string>();
  const reading = run('readonly', (store) => {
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
  if (waitForAll) {
    await reading;
    return avatars;
  }
  // 待ちきれないときは画像なし(頭文字)で出す。途中まで読めた分も使わない
  return await withTimeout(reading.then(() => avatars), AVATAR_READ_TIMEOUT_MS, new Map<string, string>());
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

// 端末の記録をすべて消すとき(/sync)に、画像の置き場所ごと消す。消し終わったら true。
// この画面で開いたままの接続があると消せないので、先に閉じる。
// 失敗したとき・ほかのタブに待たされて上限までに消し終わらないときは false
export async function deleteReceivedAvatarDb(): Promise<boolean> {
  const db = dbPromise ? await withTimeout(dbPromise, AVATAR_DELETE_TIMEOUT_MS, null) : null;
  db?.close();
  dbPromise = null;
  const deleting = new Promise<boolean>((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(true);
      return;
    }
    try {
      const request = indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
      // blocked は待たされているだけで、あとで消し終わることがあるので、上限まで待つ
    } catch {
      resolve(false);
    }
  });
  return withTimeout(deleting, AVATAR_DELETE_TIMEOUT_MS, false);
}
