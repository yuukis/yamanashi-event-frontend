import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, within, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import Groups from './Groups';
import { makeGroup, makeEvent } from '../test/fixtures';
import { fetchGroups, fetchEventsByYear, fetchUpcomingEvents, fetchEventDescription } from '../utils/api';

vi.mock('../utils/api', () => ({
  fetchGroups: vi.fn(),
  fetchEventsByYear: vi.fn(),
  fetchUpcomingEvents: vi.fn(),
  fetchEventDescription: vi.fn(),
  GROUPS_SUMMARY_FIELDS: 'key,title,sub_title,image_url,member_users_count,archive_source,archive_url',
}));

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
  FooterLastModified: () => null,
  STICKY_HEADING_TOP: '0',
  STICKY_HEADING_STUCK_SHADOW: 'none',
}));

function renderGroupsPage() {
  return renderWithChakra(
    <MemoryRouter initialEntries={['/groups']}>
      <Routes>
        <Route path={'/groups'} element={<Groups />} />
      </Routes>
    </MemoryRouter>,
  );
}

const AIBASE = makeGroup({ key: 'aibase', title: 'AI BASE', sub_title: '山梨の生成AIコミュニティ', member_users_count: 44 });
const MOKUMOKU = makeGroup({ key: 'mokumoku', title: '甲斐国もくもく会', sub_title: '毎月のもくもく会' });
const KOFURB = makeGroup({ key: 'kofurb', title: 'Kofu.rb', sub_title: '甲府のRubyコミュニティ' });

function mockData({ thisYear = [], upcoming = [] }: { thisYear?: ReturnType<typeof makeEvent>[]; upcoming?: ReturnType<typeof makeEvent>[] }) {
  vi.mocked(fetchGroups).mockResolvedValue([KOFURB, MOKUMOKU, AIBASE]);
  vi.mocked(fetchEventsByYear).mockImplementation(async (year) => ({
    events: year === 2026 ? thisYear : [],
    lastModified: null,
  }));
  vi.mocked(fetchUpcomingEvents).mockResolvedValue({ events: upcoming, lastModified: null });
}

describe('Groups', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00+09:00'));
    mockMatchMedia(true);
    vi.mocked(fetchGroups).mockReset();
    vi.mocked(fetchEventsByYear).mockReset();
    vi.mocked(fetchUpcomingEvents).mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a shelf of recent events for each active community and lists the others separately', async () => {
    mockData({
      thisYear: [
        makeEvent({ uid: 'a1', group_key: 'aibase', title: 'AI BASE #12', started_at: '2026-11-01T10:00:00+09:00' }),
      ],
      upcoming: [
        makeEvent({ uid: 'a2', group_key: 'aibase', title: 'AI BASE #13', started_at: '2026-12-20T10:00:00+09:00' }),
      ],
    });

    renderGroupsPage();

    const shelf = await screen.findByRole('article', { name: 'AI BASE' });
    expect(within(shelf).getByRole('link', { name: 'AI BASE' })).toHaveAttribute('href', '/groups/aibase');
    expect(within(shelf).getByText('山梨の生成AIコミュニティ')).toBeInTheDocument();
    expect(within(shelf).getByText('この1年で1回開催 · メンバー44人')).toBeInTheDocument();
    expect(within(shelf).getByText('次回 12/20(日)')).toBeInTheDocument();
    expect(within(shelf).getByRole('button', { name: 'AI BASE #13 の詳細を見る' })).toBeInTheDocument();
    expect(within(shelf).getByText('次回')).toBeInTheDocument();
    expect(within(shelf).getByRole('button', { name: 'AI BASE #12 の詳細を見る' })).toBeInTheDocument();

    const others = screen.getByRole('region', { name: /このほかのコミュニティ/ });
    expect(within(others).getByRole('link', { name: /Kofu\.rb/ })).toHaveAttribute('href', '/groups/kofurb');
    expect(within(others).getByText('甲府のRubyコミュニティ')).toBeInTheDocument();
    expect(screen.queryByText(/最終開催/)).not.toBeInTheDocument();

    expect(document.title).toBe('コミュニティ一覧 - Yamanashi Developer Hub');
  });

  it.each([
    ['次回の予定', 'AI BASE #13', 'https://aibase.connpass.com/event/13/'],
    ['開催済みのイベント', 'AI BASE #11', 'https://aibase.connpass.com/event/11/'],
  ])('%sを押すと、元ページへ移らずに詳細パネルが開く', async (_name, title, eventUrl) => {
    vi.mocked(fetchEventDescription).mockReset().mockResolvedValue('<p>説明の本文です。</p>');
    mockData({
      thisYear: [
        makeEvent({ uid: 'a0', group_key: 'aibase', title: 'AI BASE #11', started_at: '2026-11-20T10:00:00+09:00', ended_at: '2026-11-20T12:00:00+09:00', event_url: 'https://aibase.connpass.com/event/11/' }),
      ],
      upcoming: [
        makeEvent({ uid: 'a2', group_key: 'aibase', title: 'AI BASE #13', started_at: '2026-12-20T10:00:00+09:00', ended_at: '2026-12-20T12:00:00+09:00', event_url: 'https://aibase.connpass.com/event/13/' }),
      ],
    });

    renderGroupsPage();

    const shelf = await screen.findByRole('article', { name: 'AI BASE' });
    // 読み込みのあとの描画で、カードがパネルを開けるよう登録されるのを待つ
    await act(async () => {});
    expect(within(shelf).queryByRole('link', { name: title })).not.toBeInTheDocument();
    const cardButton = within(shelf).getByRole('button', { name: `${title} の詳細を見る` });
    fireEvent.click(cardButton);

    const panel = await screen.findByRole('dialog', { name: 'イベントの詳細' });
    expect(within(panel).getByRole('heading', { name: title })).toBeInTheDocument();
    // 棚には去年のイベントも並ぶため、説明文は開催した年から引く
    await waitFor(() => expect(fetchEventDescription).toHaveBeenCalledWith(expect.any(String), { year: 2026 }));
    await act(async () => {});
    expect(await within(panel).findByText('説明の本文です。')).toBeInTheDocument();
    // 元ページへは、パネルから行ける
    expect(within(panel).getAllByRole('link').some((link) => link.getAttribute('href') === eventUrl)).toBe(true);
  });

  it('描画し終えたら、もう棚にないイベントのパネルを開いていた印を消す', async () => {
    window.history.replaceState({ eventDetailUid: 'gone' }, '');
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    mockData({ upcoming: [makeEvent({ uid: 'a2', group_key: 'aibase', title: 'AI BASE #13', started_at: '2026-12-20T10:00:00+09:00' })] });

    renderGroupsPage();

    await screen.findByRole('article', { name: 'AI BASE' });
    await waitFor(() => expect(window.history.state?.eventDetailUid).toBeUndefined());
    raf.mockRestore();
  });

  it('narrows the active communities by theme and hides the inactive list while a theme is selected', async () => {
    const event = (uid: string, groupKey: string, keywords: string[]) => (
      makeEvent({ uid, group_key: groupKey, started_at: '2026-10-01T10:00:00+09:00', keywords })
    );
    vi.mocked(fetchGroups).mockResolvedValue([AIBASE, MOKUMOKU, KOFURB, makeGroup({ key: 'other', title: 'Other' })]);
    vi.mocked(fetchEventsByYear).mockResolvedValue({
      events: [
        event('a', 'aibase', ['AI', 'LT会']),
        event('m', 'mokumoku', ['もくもく会', 'LT会']),
        event('o', 'other', ['AI']),
      ],
      lastModified: null,
    });
    vi.mocked(fetchUpcomingEvents).mockResolvedValue({ events: [], lastModified: null });

    renderGroupsPage();
    await screen.findByRole('article', { name: 'AI BASE' });

    fireEvent.click(screen.getByRole('button', { name: 'AI' }));

    expect(screen.getByRole('article', { name: 'AI BASE' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: '甲斐国もくもく会' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'このほかのコミュニティ' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'AI' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'すべて' }));
    expect(screen.getByRole('article', { name: '甲斐国もくもく会' })).toBeInTheDocument();
  });

  it('filters both sections by the search query and keeps the structured data unfiltered', async () => {
    mockData({
      thisYear: [makeEvent({ uid: 'a1', group_key: 'aibase', started_at: '2026-11-01T10:00:00+09:00' })],
    });

    renderGroupsPage();
    await screen.findByRole('article', { name: 'AI BASE' });

    fireEvent.change(screen.getByLabelText('コミュニティ名で検索'), { target: { value: 'Ruby' } });

    expect(screen.queryByRole('article', { name: 'AI BASE' })).not.toBeInTheDocument();
    expect(screen.getByText('Kofu.rb')).toBeInTheDocument();
    expect(screen.queryByText('甲斐国もくもく会')).not.toBeInTheDocument();

    const script = document.getElementById('structured-data-groups');
    const jsonLd = JSON.parse(script!.textContent!);
    expect(jsonLd.itemListElement.map((item: { item: { name: string } }) => item.item.name)).toEqual(['AI BASE', 'Kofu.rb', '甲斐国もくもく会']);
  });

  it('shows an empty-state message when no community matches the search query', async () => {
    mockData({});

    renderGroupsPage();
    await screen.findByText('Kofu.rb');

    fireEvent.change(screen.getByLabelText('コミュニティ名で検索'), { target: { value: '存在しない名前' } });

    expect(await screen.findByText('該当するコミュニティが見つかりませんでした。')).toBeInTheDocument();
  });

  it('shows an error message when the initial fetch fails', async () => {
    mockData({});
    vi.mocked(fetchGroups).mockRejectedValue(new Error('network error'));

    renderGroupsPage();

    expect(await screen.findByText(/network error/)).toBeInTheDocument();
  });
});
