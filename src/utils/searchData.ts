import { fetchAllEvents, fetchGroups, GROUPS_SUMMARY_FIELDS } from './api';
import { enrichEventsWithGroups } from './eventGroups';
import type { ApiGroup, EventWithGroup } from '../types/events';

// savedAt: 取得した時刻(ミリ秒)
export type SearchData = { events: EventWithGroup[]; groups: ApiGroup[]; savedAt: number };

const STORAGE_KEY = 'site-search-data';
// 全期間のイベントは、API では重い部類の処理になる。同じタブで続けて検索する間は取り直さない。
export const SEARCH_DATA_MAX_AGE_MS = 10 * 60 * 1000;

function readStored(): SearchData | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    const age = Date.now() - stored?.savedAt;
    if (!(age >= 0 && age < SEARCH_DATA_MAX_AGE_MS) || !Array.isArray(stored.events) || !Array.isArray(stored.groups)) {
      return null;
    }
    return { events: stored.events, groups: stored.groups, savedAt: stored.savedAt };
  } catch {
    return null;
  }
}

export async function loadSearchData(): Promise<SearchData> {
  const stored = readStored();
  if (stored) {
    return stored;
  }
  const [events, groups] = await Promise.all([fetchAllEvents(), fetchGroups(`${GROUPS_SUMMARY_FIELDS},keywords`)]);
  const data = { events: enrichEventsWithGroups(events, groups), groups, savedAt: Date.now() };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 保存できない設定や容量不足でも、検索はできる
  }
  return data;
}
