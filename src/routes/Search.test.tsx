import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { mockMatchMedia, renderWithChakra } from '../test/test-utils';
import { makeEvent, makeGroup } from '../test/fixtures';
import { loadSearchData } from '../utils/searchData';
import Search from './Search';

const NOW = new Date('2026-12-27T12:00:00+09:00');

vi.mock('../utils/searchData', () => ({ loadSearchData: vi.fn(), SEARCH_DATA_MAX_AGE_MS: 600000 }));
vi.mock('../utils/nowTicker', () => ({ subscribeNow: () => () => {}, getNow: () => NOW }));
vi.mock('../components/Site', () => ({ SiteHeader: () => null, SiteFooter: () => null }));

const at = (date: string) => ({ started_at: `${date}T10:00:00+09:00`, ended_at: `${date}T12:00:00+09:00` });
const GROUPS = [
  makeGroup({ key: 'jaws', title: 'JAWS-UG山梨' }),
  makeGroup({ key: 'moku', title: '甲斐国もくもく会' }),
];
const EVENTS = [
  makeEvent({ uid: 'moku-next', title: 'もくもく会 #10', group_key: 'moku', group_name: '甲斐国もくもく会', keywords: ['もくもく会'], ...at('2027-01-09') }),
  makeEvent({ uid: 'lt', title: 'LT大会', group_key: 'moku', group_name: '甲斐国もくもく会', keywords: ['AWS', 'LT'], ...at('2025-05-10') }),
  ...Array.from({ length: 12 }, (_, index) => makeEvent({
    uid: `aws-${index}`, title: `AWS 勉強会 ${index}`, group_key: 'jaws', group_name: 'JAWS-UG山梨', ...at(`2024-${String(index + 1).padStart(2, '0')}-01`),
  })),
];

function renderSearch(path = '/search') {
  const router = createMemoryRouter([{ path: '/search', element: <Search /> }], { initialEntries: [path] });
  renderWithChakra(<RouterProvider router={router} />);
  return router;
}
const type = (value: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
const section = (name: RegExp) => screen.findByRole('region', { name });

describe('Search', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    mockMatchMedia(true);
    vi.mocked(loadSearchData).mockReset().mockResolvedValue({ events: EVENTS, groups: GROUPS, savedAt: NOW.getTime() });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('入力する前は、開催予定のあるキーワードとコミュニティだけを出す', async () => {
    renderSearch();
    expect(within(await section(/開催予定のあるキーワード/)).getAllByRole('button').map((button) => button.textContent)).toEqual(['もくもく会']);
    const communities = await section(/開催予定のあるコミュニティ/);
    expect(within(communities).getByRole('link', { name: '甲斐国もくもく会' })).toHaveAttribute('href', '/groups/moku');
    expect(within(communities).getByText('次の予定 1/9')).toBeInTheDocument();
    expect(within(communities).queryByText('JAWS-UG山梨')).not.toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  });

  it('予定がないときはそう伝え、コミュニティと終了したイベントを新しい順に出す', async () => {
    renderSearch('/search?q=aws');
    expect(await section(/これからのイベント/)).toHaveTextContent('「aws」の開催予定は、いまこのサイトに載っていません');

    const communities = await section(/^コミュニティ/);
    expect(within(communities).getAllByRole('link').map((link) => link.textContent)).toEqual(['JAWS-UG山梨']);
    expect(communities).toHaveTextContent('直近の開催 2024年12月');

    const past = await section(/終了したイベント/);
    expect(within(past).getAllByRole('heading', { level: 3 })).toHaveLength(10);
    expect(within(past).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('LT大会');
    fireEvent.click(within(past).getByRole('button', { name: 'さらに表示' }));
    await waitFor(() => expect(within(past).getAllByRole('heading', { level: 3 })).toHaveLength(13));
    expect(within(past).queryByRole('button', { name: 'さらに表示' })).not.toBeInTheDocument();
  });

  it('当たった部分に印を付け、題名に当たっていなければキーワードを添える', async () => {
    renderSearch('/search?q=LT大会 aws');
    const past = await section(/終了したイベント/);
    expect([...past.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['LT大会', 'AWS']);
    expect(screen.queryByRole('region', { name: /^コミュニティ/ })).not.toBeInTheDocument();
  });

  it('入力に合わせて結果と URL を変え、消すと最初の画面に戻る', async () => {
    const router = renderSearch();
    await section(/開催予定のあるキーワード/);
    type('もくもく');
    expect(await section(/これからのイベント/)).toHaveTextContent('もくもく会 #10');
    await waitFor(() => expect(router.state.location.search).toBe(`?${new URLSearchParams({ q: 'もくもく' })}`));

    fireEvent.click(screen.getByRole('button', { name: '入力を消す' }));
    expect(await section(/開催予定のあるキーワード/)).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveFocus();
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('言葉を打ち足しても、残る行は作り直さず、広げた一覧だけを最初の件数に戻す', async () => {
    renderSearch('/search?q=aw');
    const past = await section(/終了したイベント/);
    const rows = () => within(past).getAllByRole('heading', { level: 3 });
    const firstRow = rows()[0];
    fireEvent.click(within(past).getByRole('button', { name: 'さらに表示' }));
    await waitFor(() => expect(rows()).toHaveLength(13));

    type('aws');
    // 行を作り直すと、開いている詳細パネルが入力欄からフォーカスを奪う
    await waitFor(() => expect(rows()).toHaveLength(10));
    expect(rows()[0]).toBe(firstRow);
  });

  it('打ってすぐ結果を押しても、押した先の処理より前に URL を書き換える', async () => {
    const router = renderSearch('/search?q=aw');
    const past = await section(/終了したイベント/);
    type('aws');
    expect(router.state.location.search).toBe('?q=aw');
    fireEvent.click(within(past).getAllByRole('heading', { level: 3 })[0]);
    expect(router.state.location.search).toBe('?q=aws');
  });

  it('日本語の変換中は、打ちかけのローマ字を無視して探す', async () => {
    renderSearch('/search?q=もく');
    await section(/これからのイベント/);
    fireEvent.compositionStart(screen.getByRole('searchbox'));
    type('もくｍ');
    expect(screen.getByRole('searchbox')).toHaveValue('もくｍ');
    expect(screen.getByText(/#10/)).toBeInTheDocument();
    expect(screen.queryByText(/見つかりませんでした/)).not.toBeInTheDocument();
    // 変換を終えたら、打ったとおりに探す
    fireEvent.compositionEnd(screen.getByRole('searchbox'));
    expect(await screen.findByText(/「もくｍ」に当てはまる/)).toBeInTheDocument();
  });

  it('戻ってきたときにデータが古ければ1回だけ取り直し、失敗しても前の結果を残す', async () => {
    renderSearch('/search?q=ruby');
    await screen.findByText(/「ruby」に当てはまる/);
    const comeBack = () => fireEvent(document, new Event('visibilitychange'));
    comeBack();
    expect(loadSearchData).toHaveBeenCalledTimes(1);

    const later = NOW.getTime() + 600000;
    vi.setSystemTime(later);
    vi.mocked(loadSearchData).mockRejectedValueOnce(new Error('Network Error'));
    comeBack();
    await waitFor(() => expect(loadSearchData).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/Network Error/)).not.toBeInTheDocument();
    await Promise.resolve();

    const added = makeEvent({ uid: 'ruby', title: 'Ruby の会', ...at('2027-01-20') });
    vi.mocked(loadSearchData).mockResolvedValue({ events: [...EVENTS, added], groups: GROUPS, savedAt: later });
    comeBack();
    expect(await section(/これからのイベント/)).toHaveTextContent('Ruby の会');
    comeBack();
    expect(loadSearchData).toHaveBeenCalledTimes(3);
  });

  it('キーワードを押すと検索し、「戻る」で候補に戻る', async () => {
    const router = renderSearch();
    fireEvent.click(await screen.findByRole('button', { name: 'もくもく会' }));
    expect(screen.getByRole('searchbox')).toHaveValue('もくもく会');
    expect(await section(/これからのイベント/)).toBeInTheDocument();

    await router.navigate(-1);
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue(''));
    expect(await section(/開催予定のあるキーワード/)).toBeInTheDocument();
  });

  it('何も見つからなければ、そう伝えて候補を出す', async () => {
    renderSearch('/search?q=zzz');
    expect(await screen.findByText(/「zzz」に当てはまるイベントやコミュニティは見つかりませんでした/)).toBeInTheDocument();
    expect(await section(/開催予定のあるキーワード/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /これからのイベント/ })).not.toBeInTheDocument();
  });

  it('読み込めなければエラーを出し、「見つかりません」とは言わない', async () => {
    vi.mocked(loadSearchData).mockRejectedValue(new Error('Network Error'));
    renderSearch('/search?q=aws');
    expect(await screen.findByText(/Network Error/)).toBeInTheDocument();
    expect(screen.queryByText(/見つかりませんでした/)).not.toBeInTheDocument();
  });
});
