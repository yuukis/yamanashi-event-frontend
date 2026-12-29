import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IMAGE_PROXY_ALLOWED_HOSTS } from '../../shared/imageProxy';

// イベント(service.ts)とコミュニティ(groupService.ts)の画像で共通の部品。

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// ロゴや画像を省いて作ったものを使い回す時間
const PARTIAL_TTL_MS = 10 * 60 * 1000;

export type OgpResult =
  // isFinal: 頼まれた版どおりで、ロゴや画像もそろっている。長く保存してよい
  | { status: 200; body: Buffer; isFinal: boolean }
  | { status: 404 | 502 | 503 };

export type OgpImage = { body: Buffer; isComplete: boolean };

// 描く順番を待つ。イベントとコミュニティで1つを分け合う
export type RenderQueue = (task: () => Promise<Buffer>) => Promise<Buffer>;

export class BusyError extends Error {}

// 同じものを同時に頼まれたら、1回だけ行って結果を分ける
export function createDeduper<T>(limit: number): (key: string, task: () => Promise<T>) => Promise<T> {
  const running = new Map<string, Promise<T>>();
  return (key, task) => {
    const current = running.get(key);
    if (current) {
      return current;
    }
    if (running.size >= limit) {
      return Promise.reject(new BusyError('too many requests'));
    }
    const result = task().finally(() => running.delete(key));
    running.set(key, result);
    return result;
  };
}

export function timeoutUntil(deadline: number, maxMs = Infinity): AbortSignal {
  return AbortSignal.timeout(Math.max(1, Math.min(deadline - Date.now(), maxMs)));
}

// 1枚ずつ描く。同じサーバーで動く API の邪魔をしないように。
export function createRenderQueue(): RenderQueue {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const result = last.then(task);
    last = result.catch(() => undefined);
    return result;
  };
}

// API の JSON。ないものは null
export function createApiFetcher(apiOrigin: string): <T>(path: string, signal: AbortSignal) => Promise<T | null> {
  return async <T>(path: string, signal: AbortSignal) => {
    const res = await fetch(`${apiOrigin}${path}`, { signal });
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      throw new Error(`${path} returned ${res.status}`);
    }
    return await res.json() as T;
  };
}

// 作った画像の置き場所。1つのイベント・コミュニティに1枚だけ残す
export function createImageStore(dir: string) {
  async function read(name: string, partialName: string): Promise<OgpImage | null> {
    const body = await readFile(join(dir, name)).catch(() => null);
    if (body) {
      return { body, isComplete: true };
    }
    try {
      const path = join(dir, partialName);
      const { mtimeMs } = await stat(path);
      return Date.now() - mtimeMs < PARTIAL_TTL_MS ? { body: await readFile(path), isComplete: false } : null;
    } catch {
      return null;
    }
  }

  async function save(key: string, name: string, body: Buffer): Promise<void> {
    await mkdir(dir, { recursive: true });
    const temporary = join(dir, `${name}.tmp`);
    await writeFile(temporary, body);
    await rename(temporary, join(dir, name));
    const old = (await readdir(dir)).filter((other) => other.startsWith(`${key}.`) && other !== name);
    await Promise.all(old.map((other) => rm(join(dir, other), { force: true })));
  }

  return { read, save };
}

// 画像がなければ null、あるのに取れなければ undefined
export async function fetchImage(imageUrl: string | null | undefined, deadline: number): Promise<Buffer | null | undefined> {
  if (!imageUrl) {
    return null;
  }
  try {
    // 外部の人が書いた URL なので、決まった置き場所以外には取りに行かない
    const url = new URL(imageUrl);
    if (url.protocol !== 'https:' || !IMAGE_PROXY_ALLOWED_HOSTS.has(url.hostname)) {
      return null;
    }
    const res = await fetch(url, { redirect: 'manual', signal: timeoutUntil(deadline) });
    if (!res.ok || !res.body) {
      throw new Error(`returned ${res.status}`);
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > MAX_IMAGE_BYTES) {
        throw new Error('too large');
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch (err) {
    console.error(`failed to fetch image: ${imageUrl}`, err);
    return undefined;
  }
}
