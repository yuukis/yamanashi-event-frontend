import { describe, it, expect } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { EventReportCard } from './EventReportCard';
import type { EventReport } from '../data/eventReports';

const REPORT: EventReport = {
  url: 'https://example.com/report',
  title: '初夏の会を開催しました',
  publishedAt: '2026-07-07',
  community: '裏テック無尽',
  communityKey: 'ura-techmujin',
  source: 'note',
  author: '著者',
  imageUrl: 'https://example.com/image.png',
};

describe('EventReportCard', () => {
  it('opens the original article in a new tab and shows where it was published', () => {
    renderWithChakra(<EventReportCard report={REPORT} />);

    const link = screen.getByRole('link', { name: '初夏の会を開催しました' });
    expect(link).toHaveAttribute('href', REPORT.url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByText('裏テック無尽')).toBeInTheDocument();
    expect(screen.getByText('7月7日')).toHaveAttribute('datetime', '2026-07-07');
    expect(screen.getByText(/note · 著者/)).toBeInTheDocument();
  });

  it('drops the image when it can no longer be loaded', () => {
    const { container } = renderWithChakra(<EventReportCard report={REPORT} />);

    fireEvent.error(container.querySelector('img')!);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('link', { name: '初夏の会を開催しました' })).toBeInTheDocument();
  });
});
