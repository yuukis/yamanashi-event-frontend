import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import Reports from './Reports';
import { LatestReportPanel } from '../components/LatestReportPanel';
import { getEventReports } from '../utils/eventReports';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));

describe('Reports', () => {
  it('lists every report under its year, newest first', () => {
    renderWithChakra(<Reports />);

    expect(screen.getByRole('heading', { level: 1, name: '開催レポート' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
      .toEqual(getEventReports().map((report) => report.title));
    const years = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(years).toEqual([...new Set(getEventReports().map((report) => `${report.publishedAt.slice(0, 4)}年`))]);
  });
});

describe('LatestReportPanel', () => {
  it('shows only the latest report and links to the list', () => {
    renderWithChakra(<LatestReportPanel layout={'inline'} />);

    const [latest] = getEventReports();
    expect(screen.getByRole('link', { name: latest.title })).toHaveAttribute('href', latest.url);
    expect(screen.getByRole('link', { name: '開催レポートの一覧を見る' })).toHaveAttribute('href', '/reports');
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});
