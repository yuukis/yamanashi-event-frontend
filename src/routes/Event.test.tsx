import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { mockMatchMedia, renderWithChakra } from '../test/test-utils';
import { makeEvent, makeGroup } from '../test/fixtures';
import { fetchEvent, fetchEventDescription, fetchGroupEvents, fetchGroups } from '../utils/api';
import Event from './Event';

// 最終更新の表示は確かめたいので、ヘッダーとフッターだけ差し替える
vi.mock('../components/Site', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../components/Site')>()),
  SiteHeader: () => null,
  SiteFooter: () => null,
}));
vi.mock('../utils/api', () => ({
  fetchEvent: vi.fn(),
  fetchEventDescription: vi.fn(),
  fetchGroupEvents: vi.fn(),
  fetchGroups: vi.fn(),
  GROUPS_SUMMARY_FIELDS: 'key,title,sub_title,image_url,member_users_count',
}));
vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));
const FIXED_NOW = new Date('2026-12-24T12:00:00+09:00');

const event = makeEvent({
  uid: 'event_415940@connpass.com',
  title: '忘年会2026',
  event_url: 'https://techmujin.connpass.com/event/415940/',
  started_at: '2026-12-27T17:30:00+09:00',
  ended_at: '2026-12-27T19:30:00+09:00',
  group_key: 'techmujin',
  group_name: 'テック無尽',
  description: '<p>本文です。</p>',
});

function renderPage(key = '415940') {
  renderWithChakra(
    <MemoryRouter initialEntries={[`/event/${key}`]}>
      <Routes><Route path={'/event/:eventKey'} element={<Event />} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockMatchMedia(false);
  vi.mocked(fetchEvent).mockReset().mockResolvedValue({ event, lastModified: 'Thu, 24 Dec 2026 14:42:06 GMT' });
  vi.mocked(fetchEventDescription).mockReset();
  vi.mocked(fetchGroups).mockReset().mockResolvedValue([makeGroup({ key: 'techmujin', title: 'テック無尽' })]);
  vi.mocked(fetchGroupEvents).mockReset().mockResolvedValue({
    events: [
      event,
      makeEvent({ uid: 'event_1@connpass.com', title: '前回の勉強会', group_key: 'techmujin' }),
      makeEvent({ uid: 'event_2@connpass.com', title: '中止の勉強会', group_key: 'techmujin', open_status: 'cancelled' }),
    ],
    lastModified: null, page: 1, perPage: 20, totalCount: 3, totalPages: 1,
  });
});

describe('Event', () => {
  it('イベントの内容と、主催者のページへのボタンを出す', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: '忘年会2026' })).toBeInTheDocument();
    expect(fetchEvent).toHaveBeenCalledWith('event_415940@connpass.com');
    expect(screen.getByRole('link', { name: 'connpassで詳細・申し込み' })).toHaveAttribute('href', event.event_url);
    expect(await screen.findByText('本文です。')).toBeInTheDocument();
    // 説明文はイベントと一緒に受け取るので、取得し直さない
    expect(fetchEventDescription).not.toHaveBeenCalled();
    expect(document.title).toBe('忘年会2026 - Yamanashi Developer Hub');
  });

  it('これから開催されるイベントは、カレンダーに登録できる', async () => {
    renderPage();
    const button = await screen.findByRole('button', { name: 'カレンダーに登録' });
    await act(async () => button.click());
    const google = await screen.findByRole('menuitem', { name: 'Google カレンダー' });
    expect(google.getAttribute('href')).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&/);
    expect(screen.getByRole('menuitem', { name: 'Outlook' }).getAttribute('href')).toMatch(/^https:\/\/outlook\.live\.com\//);
    expect(screen.getByRole('menuitem', { name: 'Apple カレンダー・その他(.ics)' })).toHaveAttribute('href', '/event/415940.ics');
  });

  it.each([
    ['開催済み', { started_at: '2026-12-20T17:30:00+09:00', ended_at: '2026-12-20T19:30:00+09:00' }],
    ['中止', { open_status: 'cancelled' }],
  ])('%sのイベントには、カレンダーへの登録を出さない', async (_name, overrides) => {
    vi.mocked(fetchEvent).mockResolvedValue({ event: { ...event, ...overrides }, lastModified: null });
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: '忘年会2026' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'カレンダーに登録' })).not.toBeInTheDocument();
  });

  it('主催コミュニティの棚に、ほかのイベントを自分自身と中止を除いて、12か月より前のものも並べる', async () => {
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [
        event,
        makeEvent({ uid: 'event_2@connpass.com', title: '中止の勉強会', group_key: 'techmujin', open_status: 'cancelled', started_at: '2026-12-01T19:00:00+09:00' }),
        makeEvent({ uid: 'event_1@connpass.com', title: '前回の勉強会', group_key: 'techmujin', started_at: '2026-11-10T19:00:00+09:00' }),
        makeEvent({ uid: 'event_0@connpass.com', title: '2年前の勉強会', group_key: 'techmujin', started_at: '2024-10-10T19:00:00+09:00' }),
      ],
      lastModified: null, page: 1, perPage: 50, totalCount: 4, totalPages: 1,
    });
    renderPage();
    const section = await screen.findByRole('region', { name: '主催コミュニティ' });
    const list = await within(section).findByRole('list', { name: 'テック無尽のほかのイベント' });
    expect(within(list).getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['前回の勉強会', '2年前の勉強会']);
    expect(within(section).getByText('この1年で1回開催')).toBeInTheDocument();
    // 表示中のイベントは棚には並べないが、次回の予定としては伝える
    expect(within(section).getByText('次回 12/27(日)')).toBeInTheDocument();
  });

  it('この1年に開催も予定もなければ、草と回数を出さない', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ event: { ...event, started_at: '2024-12-01T17:30:00+09:00', ended_at: '2024-12-01T19:30:00+09:00' }, lastModified: null });
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [
        makeEvent({ uid: 'event_0@connpass.com', title: '2年前の勉強会', group_key: 'techmujin', started_at: '2024-10-10T19:00:00+09:00' }),
      ],
      lastModified: null, page: 1, perPage: 50, totalCount: 1, totalPages: 1,
    });
    renderPage();
    const section = await screen.findByRole('region', { name: '主催コミュニティ' });
    expect(await within(section).findByText('2年前の勉強会')).toBeInTheDocument();
    expect(within(section).queryByRole('img', { name: /直近12か月/ })).not.toBeInTheDocument();
    expect(within(section).queryByText(/回開催/)).not.toBeInTheDocument();
  });

  it('ほかのイベントがなければ、主催コミュニティの棚を出さない', async () => {
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [event], lastModified: null, page: 1, perPage: 50, totalCount: 1, totalPages: 1,
    });
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: '忘年会2026' })).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByRole('region', { name: '主催コミュニティ' })).not.toBeInTheDocument());
  });

  it('イベントの情報の最終更新の日時を、分まで出す', async () => {
    renderPage();
    expect(await screen.findByText(/最終更新: (2026年)?12月24日 23:42$/)).toBeInTheDocument();
  });

  it('最終更新の日時が分からなければ、出さない', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ event, lastModified: null });
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: '忘年会2026' })).toBeInTheDocument();
    expect(screen.queryByText(/最終更新/)).not.toBeInTheDocument();
  });

  it('中止になったイベントは中止と伝え、申し込みを勧めない', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ event: { ...event, open_status: 'cancelled', accepted: 12, limit: 20 }, lastModified: null });
    renderPage();
    expect(await screen.findByText('中止になったイベント')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'connpassで開催ページを見る' })).toBeInTheDocument();
    expect(screen.getByText('申し込み12人 / 定員20人')).toBeInTheDocument();
    // ほかのイベントのカードにも同じボタンがあるので、イベントの本文の中だけを見る
    const article = screen.getByRole('heading', { level: 1, name: '忘年会2026' }).closest('article')!;
    expect(within(article).getByRole('button', { name: '気になる' })).toBeInTheDocument();
  });

  it('コミュニティの情報が取得できなくても、イベントは見せる', async () => {
    vi.mocked(fetchGroups).mockRejectedValue(new Error('down'));
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: '忘年会2026' })).toBeInTheDocument();
  });

  it('コミュニティの情報の応答が遅くても、イベントを先に見せる', async () => {
    let resolveGroups: (groups: ReturnType<typeof makeGroup>[]) => void = () => {};
    vi.mocked(fetchGroups).mockReturnValue(new Promise((resolve) => { resolveGroups = resolve; }));
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: '忘年会2026' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'コミュニティを見る' })).not.toBeInTheDocument();

    await act(async () => resolveGroups([makeGroup({ key: 'techmujin', title: 'テック無尽' })]));
    expect(screen.getByRole('link', { name: 'コミュニティを見る' })).toHaveAttribute('href', '/groups/techmujin');
    expect(await screen.findByText('前回の勉強会')).toBeInTheDocument();
  });

  it('見つからないときと取得に失敗したときを分けて伝える', async () => {
    vi.mocked(fetchEvent).mockResolvedValueOnce(null);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'イベントが見つかりませんでした' })).toBeInTheDocument();
    vi.mocked(fetchEvent).mockRejectedValueOnce(new Error('down'));
    renderPage();
    expect(await screen.findByText('イベント情報の取得に失敗しました')).toBeInTheDocument();
  });
});
