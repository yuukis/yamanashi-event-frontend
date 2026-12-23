// 年別ページの絞り込み条件。group・keyword・area は排他で、選べるのは 1 つだけ
export type YearArchiveFilter = {
  group?: string | null;
  keyword?: string | null;
  area?: string | null;
};

// 1 つの条件だけを、group > keyword > area の優先順でクエリにする(年別ページの扱いと同じ)
function buildFilterQuery(filter: YearArchiveFilter): string {
  if (filter.group) return `?group=${encodeURIComponent(filter.group)}`;
  if (filter.keyword) return `?keyword=${encodeURIComponent(filter.keyword)}`;
  if (filter.area) return `?area=${encodeURIComponent(filter.area)}`;
  return '';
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
