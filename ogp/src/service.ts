import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { EVENT_OGP_FIELDS, getEventOgpVersion, parseEventOgpFile, type OgpEvent } from '../../shared/eventOgp';
import { IMAGE_PROXY_ALLOWED_HOSTS } from '../../shared/imageProxy';
import type { Renderer } from './render';

const API_TIMEOUT_MS = 3000;
const IMAGE_TIMEOUT_MS = 2500;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const LOGOS_TTL_MS = 10 * 60 * 1000;
const MAX_WAITING = 20;

export type OgpResult =
  | { status: 200; body: Buffer; isComplete: boolean }
  | { status: 404 | 502 | 503 };

type Options = { apiOrigin: string; cacheDir: string; render: Renderer };

export function createOgpService({ apiOrigin, cacheDir, render }: Options): (file: string) => Promise<OgpResult> {
  const inProgress = new Map<string, Promise<OgpResult>>();
  let logos: { urls: Map<string, string>; expiresAt: number } | null = null;
  let lastRender: Promise<unknown> = Promise.resolve();
  let waiting = 0;

  async function fetchJson<T>(path: string): Promise<T | null> {
    const res = await fetch(`${apiOrigin}${path}`, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      throw new Error(`${path} returned ${res.status}`);
    }
    return await res.json() as T;
  }

  // イベントの情報にはロゴが含まれないため、コミュニティの一覧から探す。取れなくても画像は作る。
  async function fetchLogoUrl(groupKey: string | null | undefined): Promise<{ url: string; isKnown: boolean }> {
    if (!groupKey) {
      return { url: '', isKnown: true };
    }
    if (!logos || logos.expiresAt < Date.now()) {
      try {
        const groups = await fetchJson<{ key: string; image_url?: string | null }[]>('/groups?fields=key,image_url');
        logos = {
          urls: new Map((groups ?? []).map((group) => [group.key, group.image_url ?? ''])),
          expiresAt: Date.now() + LOGOS_TTL_MS,
        };
      } catch (err) {
        console.error('failed to fetch groups', err);
        return { url: logos?.urls.get(groupKey) ?? '', isKnown: false };
      }
    }
    return { url: logos.urls.get(groupKey) ?? '', isKnown: true };
  }

  // 1枚ずつ描く。同じサーバーで動く API の邪魔をしないように。
  function enqueueRender(task: () => Promise<Buffer>): Promise<Buffer> {
    waiting += 1;
    const result = lastRender.then(task).finally(() => {
      waiting -= 1;
    });
    lastRender = result.catch(() => undefined);
    return result;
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

  async function create(key: string, uid: string): Promise<OgpResult> {
    let event: OgpEvent | null;
    try {
      event = await fetchJson<OgpEvent>(`/events/${encodeURIComponent(uid)}?fields=${EVENT_OGP_FIELDS.join(',')}`);
    } catch (err) {
      console.error(`${key}: failed to fetch event`, err);
      return { status: 502 };
    }
    if (!event) {
      return { status: 404 };
    }

    const logo = await fetchLogoUrl(event.group_key);
    const name = `${key}.${getEventOgpVersion(event, logo.url)}.jpg`;
    const saved = await readFile(join(cacheDir, name)).catch(() => null);
    if (saved) {
      return { status: 200, body: saved, isComplete: logo.isKnown };
    }
    if (waiting >= MAX_WAITING) {
      return { status: 503 };
    }

    const [imageData, logoData] = await Promise.all([fetchImage(event.image_url), fetchImage(logo.url)]);
    let isComplete = logo.isKnown && imageData !== undefined && logoData !== undefined;
    const target = event;
    const body = await enqueueRender(async () => {
      try {
        return await render(target, imageData ?? null, logoData ?? null);
      } catch (err) {
        // 読めない画像でも、文字だけの画像は返す
        console.error(`${key}: failed to render with images`, err);
        isComplete = false;
        return render(target, null, null);
      }
    });
    if (isComplete) {
      await save(key, name, body).catch((err) => console.error(`${key}: failed to save`, err));
    }
    return { status: 200, body, isComplete };
  }

  return async (file) => {
    const target = parseEventOgpFile(file);
    if (!target) {
      return { status: 404 };
    }
    const current = inProgress.get(target.key);
    if (current) {
      return current;
    }
    const result = create(target.key, target.uid).finally(() => inProgress.delete(target.key));
    inProgress.set(target.key, result);
    return result;
  };
}

// 画像がなければ null、あるのに取れなければ undefined
async function fetchImage(imageUrl: string | null | undefined): Promise<Buffer | null | undefined> {
  if (!imageUrl) {
    return null;
  }
  try {
    // 外部の人が書いた URL なので、決まった置き場所以外には取りに行かない
    const url = new URL(imageUrl);
    if (url.protocol !== 'https:' || !IMAGE_PROXY_ALLOWED_HOSTS.has(url.hostname)) {
      return null;
    }
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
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
