import { getRomajiMunicipality } from './eventAreas';
import { matchesSearchTerm, type SearchTerm } from './searchText';
import { sortByStartedAtAsc, sortByStartedAtDesc } from './eventSort';
import type { ApiEvent, ApiGroup, EventWithGroup } from '../types/events';

export const SEARCH_PATH = '/search';
// ヘッダーの検索アイコンが、検索ページにいるときに入力欄へ移るための目印
export const SEARCH_INPUT_ID = 'site-search-input';

export function buildSearchPath(query: string): string {
  const trimmed = query.trim();
  return trimmed ? `${SEARCH_PATH}?${new URLSearchParams({ q: trimmed })}` : SEARCH_PATH;
}

// 説明文は対象にしない。「学生」「無料」のような語が、ほとんどのイベントに当たってしまうため。
function eventMatchesTerm(event: ApiEvent, term: SearchTerm): boolean {
  // API のハッシュタグには「#」がないので、付けて比べる(「#jawsug」でも「jawsug」でも当たる)。
  // 空白や「#」で区切って、いくつか書かれていることもある
  const hashTag = event.hash_tag?.split(/[\s#＃]+/).filter(Boolean).map((tag) => `#${tag}`).join(' ');
  return [event.title, event.catch, hashTag, event.place, event.address, getRomajiMunicipality(event), ...(event.keywords ?? [])]
    .some((text) => matchesSearchTerm(text, term))
    || matchesSearchTerm(event.group_name, term, 'anywhere');
}

// 語が2つ以上あるときは、すべてに当たるものだけにする。語ごとに当たる項目が違ってもよい(「AWS 甲府」)。
export function searchEvents<T extends ApiEvent>(events: T[], terms: SearchTerm[]): T[] {
  return terms.length === 0 ? [] : events.filter((event) => terms.every((term) => eventMatchesTerm(event, term)));
}

// コミュニティは、コミュニティ自身が持つ情報だけで探す。イベントの情報を使うと、
// 発表の1つで触れただけの話題でも当たってしまう。
// keywords も、API がコミュニティ自身の名前と説明文から付けたもので、イベントの情報は入っていない。
export function searchGroups(groups: ApiGroup[], terms: SearchTerm[]): ApiGroup[] {
  return terms.length === 0 ? [] : groups.filter((group) => terms.every((term) => (
    matchesSearchTerm(group.title, term, 'anywhere') || matchesSearchTerm(group.sub_title, term)
    || (group.keywords ?? []).some((keyword) => matchesSearchTerm(keyword, term))
  )));
}

// すべての語が名前に入っているものを先にする。その中と残りは、元の順(日付の順)のまま。
// キーワードでは、話題の1つとして触れているだけのコミュニティも当たるため。
export function putNameMatchesFirst(items: GroupWithDates[], terms: SearchTerm[]): GroupWithDates[] {
  const isNameMatch = ({ group }: GroupWithDates) => terms.every((term) => matchesSearchTerm(group.title, term, 'anywhere'));
  return [...items.filter(isNameMatch), ...items.filter((item) => !isNameMatch(item))];
}

// 名前だけではなぜ出たのかが分からないときに、カードに添えるキーワード。
export function getGroupMatchedKeywords(group: ApiGroup, terms: SearchTerm[]): string[] {
  const unexplained = terms.filter((term) => !matchesSearchTerm(group.title, term, 'anywhere'));
  return (group.keywords ?? []).filter((keyword) => unexplained.some((term) => matchesSearchTerm(keyword, term)));
}

export type EventMatchReason = { keywords: string[]; isCatch: boolean; isGroupName: boolean };

// 題名と場所だけではなぜ出たのかが分からないときに、行に添えるもの。
export function getEventMatchReason(event: ApiEvent, terms: SearchTerm[]): EventMatchReason {
  const unexplained = terms.filter((term) => !matchesSearchTerm(event.title, term) && !matchesSearchTerm(event.place, term));
  const keywords = (event.keywords ?? []).filter((keyword) => unexplained.some((term) => matchesSearchTerm(keyword, term)));
  const rest = unexplained.filter((term) => !keywords.some((keyword) => matchesSearchTerm(keyword, term)));
  const isGroupName = rest.some((term) => matchesSearchTerm(event.group_name, term, 'anywhere'));
  const isCatch = rest.some((term) => (
    !matchesSearchTerm(event.group_name, term, 'anywhere') && matchesSearchTerm(event.catch, term)
  ));
  return { keywords, isCatch, isGroupName };
}

export type GroupWithDates = { group: ApiGroup; nextEvent: EventWithGroup | null; lastEvent: EventWithGroup | null };

// 次の予定が近い順に並べ、予定のないコミュニティは最近開催した順に続ける。
export function attachGroupDates(
  groups: ApiGroup[],
  futureEvents: EventWithGroup[],
  pastEvents: EventWithGroup[],
): GroupWithDates[] {
  const next = new Map([...futureEvents].sort(sortByStartedAtDesc).map((event) => [event.group_key, event]));
  const last = new Map([...pastEvents].sort(sortByStartedAtAsc).map((event) => [event.group_key, event]));
  return groups
    .map((group) => ({ group, nextEvent: next.get(group.key) ?? null, lastEvent: last.get(group.key) ?? null }))
    .sort((a, b) => {
      if (a.nextEvent && b.nextEvent) {
        return sortByStartedAtAsc(a.nextEvent, b.nextEvent);
      }
      if (a.nextEvent || b.nextEvent) {
        return a.nextEvent ? -1 : 1;
      }
      if (a.lastEvent && b.lastEvent) {
        return sortByStartedAtDesc(a.lastEvent, b.lastEvent);
      }
      return a.lastEvent ? -1 : b.lastEvent ? 1 : 0;
    });
}
