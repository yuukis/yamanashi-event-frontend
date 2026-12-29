// 星を付けたイベントだけに絞り込むときのクエリ。コミュニティ・キーワード・エリア
// (どれか1つだけ)とは別に持ち、それらと重ねて使える。
export const MARKED_FILTER_PARAM = 'marked';
const MARKED_FILTER_VALUE = '1';

export function isMarkedFilterActive(searchParams: URLSearchParams): boolean {
  return searchParams.get(MARKED_FILTER_PARAM) === MARKED_FILTER_VALUE;
}

// コミュニティ・キーワード・エリアの条件を選び直しても、星の絞り込みは残す
export function withMarkedFilterParam(params: Record<string, string>, isMarkedOnly: boolean): Record<string, string> {
  return isMarkedOnly ? { ...params, [MARKED_FILTER_PARAM]: MARKED_FILTER_VALUE } : params;
}

export function filterEventsByUids<T extends { uid: string }>(events: T[], uids: ReadonlySet<string> | null): T[] {
  return uids ? events.filter((event) => uids.has(event.uid)) : events;
}

export function countMarkedEvents(events: { uid: string }[], records: Record<string, unknown>): number {
  return events.filter((event) => event.uid in records).length;
}
