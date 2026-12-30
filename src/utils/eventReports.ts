import { EVENT_REPORTS, type EventReport } from '../data/eventReports';

export const REPORTS_PATH = '/reports';

export type EventReportYear = {
  year: number;
  reports: EventReport[];
};

// 公開日の新しい順。YYYY-MM-DD なので文字列のまま比べられる。
export function sortReportsByNewest(reports: readonly EventReport[]): EventReport[] {
  return [...reports].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getEventReports(): EventReport[] {
  return sortReportsByNewest(EVENT_REPORTS);
}

// 1つのコミュニティのレポート。公開日の新しい順
export function getGroupEventReports(groupKey: string): EventReport[] {
  return getEventReports().filter((report) => report.communityKey === groupKey);
}

export function groupReportsByYear(reports: readonly EventReport[]): EventReportYear[] {
  const years: EventReportYear[] = [];
  for (const report of sortReportsByNewest(reports)) {
    const year = Number(report.publishedAt.slice(0, 4));
    const current = years[years.length - 1];
    if (current?.year === year) {
      current.reports.push(report);
    } else {
      years.push({ year, reports: [report] });
    }
  }
  return years;
}

// Date を通すと閲覧環境のタイムゾーンで日付がずれるため、文字列から直接組み立てる。
export function formatReportDate(publishedAt: string, { withYear = false }: { withYear?: boolean } = {}): string {
  const [year, month, day] = publishedAt.split('-').map(Number);
  return `${withYear ? `${year}年` : ''}${month}月${day}日`;
}

export function formatReportSource(report: EventReport): string {
  return report.author ? `${report.source} · ${report.author}` : report.source;
}
