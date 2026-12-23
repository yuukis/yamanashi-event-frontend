export function buildYearArchivePath(year: number): string {
  return `/events/${year}`;
}

// その年の一覧を、1つのコミュニティで絞り込んだ状態で開く
export function buildYearGroupArchivePath(year: number, groupKey: string): string {
  return `${buildYearArchivePath(year)}?group=${encodeURIComponent(groupKey)}`;
}

// 「アーカイブ」の入口は、今年の年別ページを先頭から開く
export function buildCurrentYearArchivePath(now: Date = new Date()): string {
  return buildYearArchivePath(now.getFullYear());
}
