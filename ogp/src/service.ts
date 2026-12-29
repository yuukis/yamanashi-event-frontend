import { EVENT_OGP_FIELDS, getEventOgpVersion, parseEventOgpFile, type OgpEvent } from '../../shared/eventOgp';
import {
  BusyError,
  createApiFetcher,
  createDeduper,
  createImageStore,
  createRenderQueue,
  fetchImage,
  timeoutUntil,
  type OgpImage,
  type OgpResult,
  type RenderQueue,
} from './common';
import type { Renderer } from './render';

export type { OgpResult } from './common';

// Pages Function が待つのは4秒(functions/ogp/event/[file].ts)。それまでに返せるよう、
// 全体の期限を決め、間に合わないロゴや画像は省く。
const TOTAL_TIMEOUT_MS = 3000;
const EVENT_TIMEOUT_MS = 2000;
const GROUPS_TIMEOUT_MS = 1500;

const MAX_LOOKUPS = 30;
const MAX_RENDERS = 8;

const EVENT_TTL_MS = 60 * 1000;
// 版が合わないときは取り直す。ただし、でたらめな版で何度も取りに行かせられないよう間を空ける。
const EVENT_RECHECK_MS = 5 * 1000;
const MAX_EVENTS = 1000;
const LOGOS_TTL_MS = 10 * 60 * 1000;
const LOGOS_RETRY_MS = 60 * 1000;

// queue: 描く順番。コミュニティの画像と分け合うときに渡す
type Options = { apiOrigin: string; cacheDir: string; render: Renderer; queue?: RenderQueue };

export function createOgpService({ apiOrigin, cacheDir, render, queue = createRenderQueue() }: Options): (file: string, version?: string) => Promise<OgpResult> {
  const events = new Map<string, { event: OgpEvent | null; fetchedAt: number }>();
  const dedupeLookup = createDeduper<OgpEvent | null>(MAX_LOOKUPS);
  // 画像の取得から保存までをまとめて数える
  const dedupeRender = createDeduper<OgpImage>(MAX_RENDERS);
  const dedupeLogos = createDeduper<void>(1);
  let logos = { urls: new Map<string, string>(), isKnown: false, expiresAt: 0 };
  const fetchJson = createApiFetcher(apiOrigin);
  const store = createImageStore(cacheDir);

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

  async function getImage(key: string, event: OgpEvent, deadline: number): Promise<OgpImage> {
    const logoUrl = (event.group_key && logos.urls.get(event.group_key)) || '';
    const isLogoKnown = !event.group_key || logos.isKnown;
    const base = `${key}.${getEventOgpVersion(event, logoUrl)}`;
    const name = `${base}.jpg`;
    const partialName = `${base}.partial.jpg`;
    const saved = await store.read(name, partialName);
    if (saved) {
      return saved;
    }
    return dedupeRender(name, async () => {
      const [image, logo] = await Promise.all([fetchImage(event.image_url, deadline), fetchImage(logoUrl, deadline)]);
      const isComplete = isLogoKnown && image !== undefined && logo !== undefined;
      const body = await queue(() => render(event, image ?? null, logo ?? null));
      await store.save(key, isComplete ? name : partialName, body).catch((err) => console.error(`${key}: failed to save`, err));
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
