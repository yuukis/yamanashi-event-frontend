import { describe, it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { YearSummaryCard } from './YearSummaryCard';
import { getGroupInitial } from '../utils/eventsSummary';
import type { ApiGroupActivity, ApiHeatmapBucket, ApiYearSummary } from '../types/events';

function makeYearSummary(overrides: Partial<ApiYearSummary> = {}): ApiYearSummary {
  return { year: 2020, event_count: 0, groups: [], ...overrides };
}

function makeGroupActivity(overrides: Partial<ApiGroupActivity> = {}): ApiGroupActivity {
  return { key: 'group-1', name: 'Group 1', event_count: 1, ...overrides };
}

function makeMonths(counts: number[]): ApiHeatmapBucket[] {
  return counts.map((count, i) => ({ period: `2020-${String(i + 1).padStart(2, '0')}`, count }));
}

function renderCard(summary: Partial<ApiYearSummary>, months = makeMonths(Array(12).fill(0)), maxMonthCount = 0) {
  return renderWithChakra(
    <YearSummaryCard summary={makeYearSummary({ event_count: 1, groups: [makeGroupActivity()], ...summary })}
                     months={months}
                     maxMonthCount={maxMonthCount}
                     />,
  );
}

describe('YearSummaryCard', () => {
  it('links the year heading and the list link to its /events/:year page', () => {
    renderCard({ year: 2019 });

    expect(screen.getByRole('link', { name: '2019年' })).toHaveAttribute('href', '/events/2019');
    expect(screen.getAllByRole('link', { name: '2019年のイベント一覧へ' })[0]).toHaveAttribute('href', '/events/2019');
  });

  it('shows a slim "記録なし" card without links or a chart when the year has no records', () => {
    const { container } = renderWithChakra(
      <YearSummaryCard summary={makeYearSummary({ year: 2010 })} months={makeMonths(Array(12).fill(0))} maxMonthCount={0} />,
    );

    expect(screen.getByText('記録なし')).toBeInTheDocument();
    expect(screen.getByText('2010年')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(container.querySelectorAll('[data-month-bar]')).toHaveLength(0);
  });

  it('does not show the event count as text', () => {
    renderCard({ event_count: 76 });

    expect(screen.queryByText(/76/)).not.toBeInTheDocument();
  });

  it('renders one bar per month bucket', () => {
    const { container } = renderCard({});

    expect(container.querySelectorAll('[data-month-bar]')).toHaveLength(12);
  });

  it('marks only months with events for accent styling', () => {
    const { container } = renderCard({}, makeMonths([0, 3, 0]), 3);

    expect(container.querySelector('[data-month-bar="2020-01"]')).toHaveAttribute('data-has-events', 'false');
    expect(container.querySelector('[data-month-bar="2020-02"]')).toHaveAttribute('data-has-events', 'true');
  });

  it('reveals a month bar tooltip on hover', async () => {
    const { container } = renderCard({}, makeMonths([0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 5);

    fireEvent.pointerEnter(container.querySelector('[data-month-bar="2020-03"]') as HTMLElement);

    expect(await screen.findByText('3月: 5件')).toBeInTheDocument();
  });

  it('reveals a month bar tooltip on keyboard focus, not only on hover', async () => {
    const { container } = renderCard({}, makeMonths([0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0]), 2);

    const bar = container.querySelector('[data-month-bar="2020-08"]') as HTMLElement;
    expect(bar).toHaveAttribute('tabindex', '0');

    fireEvent.focus(bar);

    expect(await screen.findByText('8月: 2件')).toBeInTheDocument();
  });

  it('shows every community by name, with no cap or overflow indicator', () => {
    const groups = Array.from({length: 12}).map((_, i) => makeGroupActivity({ key: `g${i}`, name: `Group ${i}` }));
    const { container } = renderCard({ groups });

    expect(container.querySelectorAll('[data-community]')).toHaveLength(12);
    expect(screen.getByText('Group 11')).toBeInTheDocument();
    expect(screen.queryByText(/^\+\d+$/)).not.toBeInTheDocument();
  });

  it('orders communities by that year\'s event count, then by name, without showing the counts', () => {
    const groups = [
      makeGroupActivity({ key: 'few', name: 'Few', event_count: 2 }),
      makeGroupActivity({ key: 'many', name: 'Many', event_count: 12 }),
      makeGroupActivity({ key: 'b', name: 'B tie', event_count: 5 }),
      makeGroupActivity({ key: 'a', name: 'A tie', event_count: 5 }),
    ];
    const { container } = renderCard({ groups });

    const order = Array.from(container.querySelectorAll('[data-community]')).map((el) => el.getAttribute('data-community'));
    expect(order).toEqual(['many', 'a', 'b', 'few']);
    expect(screen.queryByText('12')).not.toBeInTheDocument();
  });

  it('links each community to that year\'s list filtered by the community', () => {
    renderCard({ year: 2025, groups: [makeGroupActivity({ key: 'aibase', name: 'AI BASE' })] });

    for (const link of screen.getAllByRole('link', { name: '2025年のAI BASEのイベント' })) {
      expect(link).toHaveAttribute('href', '/events/2025?group=aibase');
    }
  });

  it('shows the logo-only grid until "名前で見る" is pressed, then switches back', () => {
    const { container } = renderCard({ groups: [makeGroupActivity({ key: 'g1', name: 'shingen.py' })] });

    expect(container.querySelector('[data-community-logo="g1"]')).toBeInTheDocument();
    // 切り替えはスマホの幅だけで見せる。テストの画面幅では隠れて名前が付かないため、文字から探す
    const toggle = screen.getByText('名前で見る').closest('button') as HTMLElement;
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);

    expect(container.querySelector('[data-community-logo="g1"]')).not.toBeInTheDocument();
    expect(screen.getByText('ロゴだけにする').closest('button')).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows the first letter of the name for a community without a logo', () => {
    const { container } = renderCard({ groups: [makeGroupActivity({ key: 'kofurb', name: 'Kofu.rb', image_url: undefined })] });

    const tile = container.querySelector('[data-community="kofurb"]') as HTMLElement;
    expect(tile.querySelector('img')).toBeNull();
    expect(tile).toHaveTextContent('K');
  });

  it('shows the logo image when the community has one', () => {
    const { container } = renderCard({ groups: [makeGroupActivity({ key: 'g1', image_url: 'https://example.com/logo.png' })] });

    expect(container.querySelector('[data-community="g1"] img')).toHaveAttribute('src', 'https://example.com/logo.png');
  });
});

describe('getGroupInitial', () => {
  it('returns the first character, ignoring leading spaces', () => {
    expect(getGroupInitial('  甲斐国もくもく会')).toBe('甲');
  });

  it('keeps a character made of two code units whole', () => {
    expect(getGroupInitial('𠮷田会')).toBe('𠮷');
  });

  it('falls back to "?" for an empty name', () => {
    expect(getGroupInitial('   ')).toBe('?');
  });
});
