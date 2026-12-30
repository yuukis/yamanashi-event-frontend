import { describe, it, expect } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { GroupReportsPanel } from './GroupReportsPanel';
import type { EventReport } from '../data/eventReports';

function makeReports(count: number): EventReport[] {
  return Array.from({ length: count }, (_, index) => ({
    url: `https://example.com/${index + 1}`,
    title: `レポート${index + 1}`,
    publishedAt: '2023-09-16',
    community: '裏テック無尽',
    communityKey: 'ura-techmujin',
    source: 'note',
    imageUrl: `https://example.com/${index + 1}.png`,
  }));
}

describe('GroupReportsPanel', () => {
  it('links to the original article and shows the year, without repeating the community name', () => {
    renderWithChakra(<GroupReportsPanel reports={makeReports(1)} />);

    expect(screen.getByRole('heading', { name: '開催レポート', level: 2 })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'レポート1' });
    expect(link).toHaveAttribute('href', 'https://example.com/1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByText('2023年9月16日')).toBeInTheDocument();
    expect(screen.queryByText(/裏テック無尽/)).not.toBeInTheDocument();
  });

  it('links to the page listing every report', () => {
    renderWithChakra(<GroupReportsPanel reports={makeReports(1)} />);

    expect(screen.getByRole('link', { name: '開催レポートの一覧を見る' })).toHaveAttribute('href', '/reports');
  });

  it('shows no more button for up to three reports', () => {
    renderWithChakra(<GroupReportsPanel reports={makeReports(3)} />);

    expect(screen.getAllByRole('link', { name: /^レポート/ })).toHaveLength(3);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the rest in place when there are more than three', () => {
    renderWithChakra(<GroupReportsPanel reports={makeReports(5)} />);
    expect(screen.getAllByRole('link', { name: /^レポート/ })).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: '開催レポートをもっと見る' }));

    expect(screen.getAllByRole('link', { name: /^レポート/ })).toHaveLength(5);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps the title when the image cannot be loaded', () => {
    const { container } = renderWithChakra(<GroupReportsPanel reports={makeReports(1)} />);

    fireEvent.error(container.querySelector('img')!);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('link', { name: 'レポート1' })).toBeInTheDocument();
  });
});
