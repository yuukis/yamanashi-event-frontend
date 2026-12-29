import { MARKED_FILTER_PARAM } from './markedFilter';

// 年別ページの絞り込み条件。group・keyword・area は排他で、選べるのは 1 つだけ。
// marked(星を付けたイベントだけ)は別枠で、どれとも重ねられる
export type YearArchiveFilter = {
  group?: string | null;
  keyword?: string | null;
  area?: string | null;
  marked?: boolean;
};

// group・keyword・area は 1 つだけを、group > keyword > area の優先順でクエリにする
// (年別ページの扱いと同じ)。星の絞り込みはその後ろに足す
function buildFilterQuery(filter: YearArchiveFilter): string {
  const params: string[] = [];
  if (filter.group) params.push(`group=${encodeURIComponent(filter.group)}`);
  else if (filter.keyword) params.push(`keyword=${encodeURIComponent(filter.keyword)}`);
  else if (filter.area) params.push(`area=${encodeURIComponent(filter.area)}`);
  if (filter.marked) params.push(`${MARKED_FILTER_PARAM}=1`);
  return params.length > 0 ? `?${params.join('&')}` : '';
}

// 年を切り替えたらページの先頭(見出しと草)から見せるため、アンカーは付けない
export function buildYearArchivePath(year: number, filter: YearArchiveFilter = {}): string {
  return `/events/${year}${buildFilterQuery(filter)}`;
}

// その年の一覧を、1つのコミュニティで絞り込んだ状態で開く
export function buildYearGroupArchivePath(year: number, groupKey: string): string {
  return buildYearArchivePath(year, { group: groupKey });
}

// 「アーカイブ」の入口は、今年の年別ページを先頭から開く
export function buildCurrentYearArchivePath(now: Date = new Date()): string {
  return buildYearArchivePath(now.getFullYear());
}

// 読み込んだ一覧の「これより前」が載っている年。いちばん古いイベントの年で、
// 年が明けた直後に前の年のイベントまで並んでいても、その続きの年を指す。
// started_at は日本時間の日時なので、先頭の 4 文字がその年になる。
export function getYearBeforeLoadedEvents(events: { started_at: string }[], now: Date = new Date()): number {
  const years = events.map((event) => parseInt(event.started_at.slice(0, 4), 10)).filter(Number.isFinite);
  return years.length > 0 ? Math.min(...years) : now.getFullYear();
}
