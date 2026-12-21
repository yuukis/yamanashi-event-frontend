import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import Widgets from './Widgets';
import { makeGroup } from '../test/fixtures';
import { fetchEvents, fetchGroups } from '../utils/api';

vi.mock('../utils/api', () => ({
  fetchGroups: vi.fn(),
  fetchEvents: vi.fn(),
}));

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));

describe('Widgets', () => {
  beforeEach(() => {
    vi.mocked(fetchGroups).mockReset();
    vi.mocked(fetchEvents).mockReset();
  });

  it('offers all three blog parts once the communities are loaded', async () => {
    vi.mocked(fetchGroups).mockResolvedValue([makeGroup({ key: 'aibase', title: 'AI BASE' })]);
    vi.mocked(fetchEvents).mockResolvedValue({ events: [], lastModified: null });

    renderWithChakra(<Widgets />);

    expect(screen.getByRole('heading', { level: 1, name: 'ブログパーツ' })).toBeInTheDocument();
    expect(await screen.findByText('次回イベント予定')).toBeInTheDocument();
    expect(screen.getByText('イベント一覧')).toBeInTheDocument();
    expect(screen.getByText('イベントカレンダー')).toBeInTheDocument();
  });

  it('still offers the list and calendar when the communities cannot be loaded', async () => {
    vi.mocked(fetchGroups).mockRejectedValue(new Error('network'));
    vi.mocked(fetchEvents).mockRejectedValue(new Error('network'));

    renderWithChakra(<Widgets />);

    expect(await screen.findByText('イベント一覧')).toBeInTheDocument();
    expect(screen.getByText('イベントカレンダー')).toBeInTheDocument();
    expect(screen.queryByText('次回イベント予定')).not.toBeInTheDocument();
  });

  it('points to the slide mode for showing events at a venue', async () => {
    vi.mocked(fetchGroups).mockResolvedValue([]);
    vi.mocked(fetchEvents).mockResolvedValue({ events: [], lastModified: null });

    renderWithChakra(<Widgets />);

    expect(await screen.findByRole('link', { name: 'スライドモードを開く' })).toHaveAttribute('href', '/slides');
  });
});
