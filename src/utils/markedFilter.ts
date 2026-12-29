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

// コミュニティ・キーワード・エリアのどれか1つを選び直した URL。星の絞り込みは今の URL から引き継ぐ
export function replacePickedFilter(current: URLSearchParams, picked: Record<string, string>): URLSearchParams {
  return new URLSearchParams(withMarkedFilterParam(picked, isMarkedFilterActive(current)));
}

// 星の絞り込みだけを外した URL。バッジの×は押してから少し後に動くので、切り替えではなく外すだけにする
export function clearMarkedFilter(current: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete(MARKED_FILTER_PARAM);
  return next;
}

// 星の絞り込みだけを切り替えた URL。ほかの条件はそのまま残す
export function toggleMarkedFilter(current: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(current);
  if (isMarkedFilterActive(current)) {
    next.delete(MARKED_FILTER_PARAM);
  } else {
    next.set(MARKED_FILTER_PARAM, MARKED_FILTER_VALUE);
  }
  return next;
}
