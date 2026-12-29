import { join } from 'node:path';
import {
  GROUP_OGP_FIELDS,
  GROUP_OGP_KEYWORD_SOURCE_COUNT,
  getGroupOgpContentVersion,
  getGroupOgpVersion,
  parseGroupOgpFile,
  rankGroupKeywords,
  selectGroupOgpKeywords,
  type OgpGroup,
} from '../../shared/groupOgp';
import { buildCommonKeywords, buildCommunityShelves, mergeEvents } from '../../src/utils/communityDirectory';
import type { ApiEvent, ApiGroup } from '../../src/types/events';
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
import type { GroupRenderer } from './groupRender';

// コミュニティのページの画像。流れはイベントの画像(service.ts)と同じで、
// Pages Function(functions/ogp/group/[file].ts)が待つ4秒までに返す。
const TOTAL_TIMEOUT_MS = 3000;
const GROUP_TIMEOUT_MS = 2000;
// どこにでも付く語の取得は、依頼の期限では打ち切らない。API が遅くても最後まで取り、次の依頼から使う
const COMMON_TIMEOUT_MS = 10 * 1000;

const MAX_LOOKUPS = 30;
const MAX_RENDERS = 8;

const GROUP_TTL_MS = 60 * 1000;
// 版が合わないときは取り直す。ただし、でたらめな版で何度も取りに行かせられないよう間を空ける。
const GROUP_RECHECK_MS = 5 * 1000;
const MAX_GROUPS = 500;
// どこにでも付く語は、全コミュニティの直近12か月から決まるので、ゆっくりしか変わらない
const COMMON_TTL_MS = 60 * 60 * 1000;
const COMMON_RETRY_MS = 60 * 1000;
// キーワードを数えるのは直近20件(中止を含めて数える)なので、その件数だけ取る
const EVENTS_PER_PAGE = GROUP_OGP_KEYWORD_SOURCE_COUNT;
const EVENT_FIELDS = 'uid,open_status,keywords';
const DIRECTORY_EVENT_FIELDS = 'uid,started_at,group_key,keywords';

type Options = { apiOrigin: string; cacheDir: string; render: GroupRenderer; queue?: RenderQueue };
type GroupData = { group: OgpGroup; rankedKeywords: string[] };

export function createGroupOgpService({ apiOrigin, cacheDir, render, queue = createRenderQueue() }: Options): (file: string, version?: string) => Promise<OgpResult> {
  const groups = new Map<string, { data: GroupData | null; fetchedAt: number }>();
  const dedupeLookup = createDeduper<GroupData | null>(MAX_LOOKUPS);
  const dedupeRender = createDeduper<OgpImage>(MAX_RENDERS);
  const dedupeCommon = createDeduper<void>(1);
  let common = { keywords: new Set<string>(), isKnown: false, expiresAt: 0 };
  const fetchJson = createApiFetcher(apiOrigin);
  // イベントの画像と名前が重ならないよう、分けて置く
  const store = createImageStore(join(cacheDir, 'group'));

  async function getGroup(key: string, version: string, deadline: number): Promise<GroupData | null> {
    const known = groups.get(key);
    if (known) {
      const age = Date.now() - known.fetchedAt;
      const isExpected = known.data !== null
        && (!version || getGroupOgpVersion(known.data.group, known.data.rankedKeywords) === version);
      if (age < (isExpected ? GROUP_TTL_MS : GROUP_RECHECK_MS)) {
        return known.data;
      }
    }
    return dedupeLookup(key, async () => {
      const signal = timeoutUntil(deadline, GROUP_TIMEOUT_MS);
      const encoded = encodeURIComponent(key);
      const [group, events] = await Promise.all([
        fetchJson<OgpGroup>(`/groups/${encoded}?fields=${GROUP_OGP_FIELDS.join(',')}`, signal),
        fetchJson<ApiEvent[]>(`/groups/${encoded}/events?fields=${EVENT_FIELDS}&per_page=${EVENTS_PER_PAGE}&order=desc`, signal),
      ]);
      const data = group && { group, rankedKeywords: rankGroupKeywords(events ?? []) };
      groups.delete(key);
      groups.set(key, { data, fetchedAt: Date.now() });
      if (groups.size > MAX_GROUPS) {
        groups.delete(groups.keys().next().value!);
      }
      return data;
    });
  }

  // /groups のテーマと同じ決まりで、どこにでも付く語を決める。取れなくても画像は作る(語は除かない)。
  // 依頼は期限までしか待たず、取得はそのまま続ける
  async function refreshCommonKeywords(deadline: number): Promise<void> {
    if (common.expiresAt > Date.now()) {
      return;
    }
    const loading = dedupeCommon('common', async () => {
      try {
        const signal = AbortSignal.timeout(COMMON_TIMEOUT_MS);
        const now = new Date();
        const year = now.getFullYear();
        const [allGroups, lastYear, thisYear, upcoming] = await Promise.all([
          fetchJson<ApiGroup[]>('/groups?fields=key,title', signal),
          fetchJson<ApiEvent[]>(`/events/year/${year - 1}?fields=${DIRECTORY_EVENT_FIELDS}`, signal),
          fetchJson<ApiEvent[]>(`/events/year/${year}?fields=${DIRECTORY_EVENT_FIELDS}`, signal),
          fetchJson<ApiEvent[]>(`/events/upcoming?fields=${DIRECTORY_EVENT_FIELDS}`, signal),
        ]);
        const shelves = buildCommunityShelves(allGroups ?? [], mergeEvents(lastYear ?? [], thisYear ?? [], upcoming ?? []), now);
        common = { keywords: buildCommonKeywords(shelves), isKnown: true, expiresAt: Date.now() + COMMON_TTL_MS };
      } catch (err) {
        console.error('failed to fetch common keywords', err);
        common = { ...common, expiresAt: Date.now() + COMMON_RETRY_MS };
      }
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveUp = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, Math.max(0, deadline - Date.now()));
    });
    try {
      await Promise.race([loading, giveUp]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function getImage(key: string, { group, rankedKeywords }: GroupData, deadline: number): Promise<OgpImage> {
    const keywords = selectGroupOgpKeywords(rankedKeywords, common.keywords);
    const isCommonKnown = common.isKnown;
    // 除く語が変わると描く内容も変わるので、保存の名前は描く内容から決める
    const base = `${key}.${getGroupOgpContentVersion(group, keywords)}`;
    const name = `${base}.jpg`;
    const partialName = `${base}.partial.jpg`;
    const saved = await store.read(name, partialName);
    if (saved) {
      return saved;
    }
    return dedupeRender(name, async () => {
      const logo = await fetchImage(group.image_url, deadline);
      const isComplete = isCommonKnown && logo !== undefined;
      const body = await queue(() => render(group, keywords, logo ?? null));
      await store.save(key, isComplete ? name : partialName, body).catch((err) => console.error(`group ${key}: failed to save`, err));
      return { body, isComplete };
    });
  }

  return async (file, version = '') => {
    const target = parseGroupOgpFile(file);
    if (!target) {
      return { status: 404 };
    }
    const { key } = target;
    const deadline = Date.now() + TOTAL_TIMEOUT_MS;
    try {
      const [data] = await Promise.all([getGroup(key, version, deadline), refreshCommonKeywords(deadline)]);
      if (!data) {
        return { status: 404 };
      }
      const { body, isComplete } = await getImage(key, data, deadline);
      return { status: 200, body, isFinal: isComplete && getGroupOgpVersion(data.group, data.rankedKeywords) === version };
    } catch (err) {
      if (err instanceof BusyError) {
        return { status: 503 };
      }
      console.error(`group ${key}: failed to create`, err);
      return { status: 502 };
    }
  };
}
