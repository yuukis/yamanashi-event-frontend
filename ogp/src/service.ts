import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { EVENT_OGP_FIELDS, getEventOgpVersion, parseEventOgpFile, type OgpEvent } from '../../shared/eventOgp';
import { IMAGE_PROXY_ALLOWED_HOSTS } from '../../shared/imageProxy';
import type { Renderer } from './render';

// Pages Function が待つのは4秒(functions/ogp/event/[file].ts)。それまでに返せるよう、
// 全体の期限を決め、間に合わないロゴや画像は省く。
const TOTAL_TIMEOUT_MS = 3000;
const EVENT_TIMEOUT_MS = 2000;
const GROUPS_TIMEOUT_MS = 1500;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_LOOKUPS = 30;
const MAX_RENDERS = 8;

const EVENT_TTL_MS = 60 * 1000;
// 版が合わないときは取り直す。ただし、でたらめな版で何度も取りに行かせられないよう間を空ける。
const EVENT_RECHECK_MS = 5 * 1000;
const MAX_EVENTS = 1000;
const LOGOS_TTL_MS = 10 * 60 * 1000;
const LOGOS_RETRY_MS = 60 * 1000;
// ロゴや画像を省いて作ったものを使い回す時間
const PARTIAL_TTL_MS = 10 * 60 * 1000;

export type OgpResult =
  // isFinal: 頼まれた版どおりで、ロゴや画像もそろっている。長く保存してよい
  | { status: 200; body: Buffer; isFinal: boolean }
  | { status: 404 | 502 | 503 };

type Options = { apiOrigin: string; cacheDir: string; render: Renderer };
type OgpImage = { body: Buffer; isComplete: boolean };

class BusyError extends Error {}

// 同じものを同時に頼まれたら、1回だけ行って結果を分ける
function createDeduper<T>(limit: number): (key: string, task: () => Promise<T>) => Promise<T> {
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

function timeoutUntil(deadline: number, maxMs = Infinity): AbortSignal {
  return AbortSignal.timeout(Math.max(1, Math.min(deadline - Date.now(), maxMs)));
}

export function createOgpService({ apiOrigin, cacheDir, render }: Options): (file: string, version?: string) => Promise<OgpResult> {
  const events = new Map<string, { event: OgpEvent | null; fetchedAt: number }>();
  const dedupeLookup = createDeduper<OgpEvent | null>(MAX_LOOKUPS);
  // 画像の取得から保存までをまとめて数える
  const dedupeRender = createDeduper<OgpImage>(MAX_RENDERS);
  const dedupeLogos = createDeduper<void>(1);
  let logos = { urls: new Map<string, string>(), isKnown: false, expiresAt: 0 };
  let lastRender: Promise<unknown> = Promise.resolve();

  async function fetchJson<T>(path: string, signal: AbortSignal): Promise<T | null> {
    const res = await fetch(`${apiOrigin}${path}`, { signal });
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      throw new Error(`${path} returned ${res.status}`);
    }
    return await res.json() as T;
  }

  async function getEvent(uid: string, version: string, deadline: number): Promise<OgpEvent | null> {
    const known = events.get(uid);
    if (known) {
      const age = Date.now() - known.fetchedAt;
      const isExpected = known.event !== null && (!version || getEventOgpVersion(known.event) === version);
      if (age < (isExpected ? EVENT_TTL_MS : EVENT_RECHECK_MS)) {
        return known.event;
      }
    }
    return dedupeLookup(uid, async () => {
      const path = `/events/${encodeURIComponent(uid)}?fields=${EVENT_OGP_FIELDS.join(',')}`;
      const event = await fetchJson<OgpEvent>(path, timeoutUntil(deadline, EVENT_TIMEOUT_MS));
      events.delete(uid);
      events.set(uid, { event, fetchedAt: Date.now() });
      if (events.size > MAX_EVENTS) {
        events.delete(events.keys().next().value!);
      }
      return event;
    });
  }

  // イベントの情報にはロゴが含まれないため、コミュニティの一覧から探す。取れなくても画像は作る。
  function refreshLogos(deadline: number): Promise<void> {
    if (logos.expiresAt > Date.now()) {
      return Promise.resolve();
    }
    return dedupeLogos('groups', async () => {
      try {
        const signal = timeoutUntil(deadline, GROUPS_TIMEOUT_MS);
        const groups = await fetchJson<{ key: string; image_url?: string | null }[]>('/groups?fields=key,image_url', signal);
        logos = {
          urls: new Map((groups ?? []).map((group) => [group.key, group.image_url ?? ''])),
          isKnown: true,
          expiresAt: Date.now() + LOGOS_TTL_MS,
        };
      } catch (err) {
        console.error('failed to fetch groups', err);
        logos = { ...logos, expiresAt: Date.now() + LOGOS_RETRY_MS };
      }
    });
  }

  // 1枚ずつ描く。同じサーバーで動く API の邪魔をしないように。
  function enqueueRender(task: () => Promise<Buffer>): Promise<Buffer> {
    const result = lastRender.then(task);
    lastRender = result.catch(() => undefined);
    return result;
  }

  async function readSaved(name: string, partialName: string): Promise<OgpImage | null> {
    const body = await readFile(join(cacheDir, name)).catch(() => null);
    if (body) {
      return { body, isComplete: true };
    }
    try {
      const path = join(cacheDir, partialName);
      const { mtimeMs } = await stat(path);
      return Date.now() - mtimeMs < PARTIAL_TTL_MS ? { body: await readFile(path), isComplete: false } : null;
    } catch {
      return null;
    }
  }

  async function save(key: string, name: string, body: Buffer): Promise<void> {
    await mkdir(cacheDir, { recursive: true });
    const temporary = join(cacheDir, `${name}.tmp`);
    await writeFile(temporary, body);
    await rename(temporary, join(cacheDir, name));
    // 1つのイベントに1枚だけ残す
    const old = (await readdir(cacheDir)).filter((other) => other.startsWith(`${key}.`) && other !== name);
    await Promise.all(old.map((other) => rm(join(cacheDir, other), { force: true })));
  }

  async function getImage(key: string, event: OgpEvent, deadline: number): Promise<OgpImage> {
    const logoUrl = (event.group_key && logos.urls.get(event.group_key)) || '';
    const isLogoKnown = !event.group_key || logos.isKnown;
    const base = `${key}.${getEventOgpVersion(event, logoUrl)}`;
    const name = `${base}.jpg`;
    const partialName = `${base}.partial.jpg`;
    const saved = await readSaved(name, partialName);
    if (saved) {
      return saved;
    }
    return dedupeRender(name, async () => {
      const [image, logo] = await Promise.all([fetchImage(event.image_url, deadline), fetchImage(logoUrl, deadline)]);
      const isComplete = isLogoKnown && image !== undefined && logo !== undefined;
      const body = await enqueueRender(() => render(event, image ?? null, logo ?? null));
      await save(key, isComplete ? name : partialName, body).catch((err) => console.error(`${key}: failed to save`, err));
      return { body, isComplete };
    });
  }

  return async (file, version = '') => {
    const target = parseEventOgpFile(file);
    if (!target) {
      return { status: 404 };
    }
    const { key, uid } = target;
    const deadline = Date.now() + TOTAL_TIMEOUT_MS;
    try {
      const [event] = await Promise.all([getEvent(uid, version, deadline), refreshLogos(deadline)]);
      if (!event) {
        return { status: 404 };
      }
      const { body, isComplete } = await getImage(key, event, deadline);
      return { status: 200, body, isFinal: isComplete && getEventOgpVersion(event) === version };
    } catch (err) {
      if (err instanceof BusyError) {
        return { status: 503 };
      }
      console.error(`${key}: failed to create`, err);
      return { status: 502 };
    }
  };
}

// 画像がなければ null、あるのに取れなければ undefined
async function fetchImage(imageUrl: string | null | undefined, deadline: number): Promise<Buffer | null | undefined> {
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
