import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { mockMatchMedia, renderWithChakra } from '../test/test-utils';
import { makeEvent, makeGroup } from '../test/fixtures';
import { fetchEvent, fetchEventDescription, fetchGroupEvents, fetchGroups } from '../utils/api';
import Event from './Event';

vi.mock('../components/Site', () => ({ SiteHeader: () => null, SiteFooter: () => null }));
vi.mock('../utils/api', () => ({
  fetchEvent: vi.fn(),
  fetchEventDescription: vi.fn(),
  fetchGroupEvents: vi.fn(),
  fetchGroups: vi.fn(),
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
  vi.mocked(fetchEvent).mockReset().mockResolvedValue(event);
  vi.mocked(fetchEventDescription).mockReset().mockResolvedValue('<p>本文です。</p>');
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
    // 年を指定しないと、古いイベントの説明文が取得できない
    expect(fetchEventDescription).toHaveBeenCalledWith(event.uid, { year: 2026 });
    expect(document.title).toBe('忘年会2026 - Yamanashi Developer Hub');
  });

  it('同じコミュニティのほかのイベントを、自分自身と中止を除いて並べる', async () => {
    renderPage();
    const others = await screen.findByRole('region', { name: 'テック無尽のほかのイベント' });
    expect(await within(others).findByText('前回の勉強会')).toBeInTheDocument();
    expect(within(others).queryByText('忘年会2026')).not.toBeInTheDocument();
    expect(within(others).queryByText('中止の勉強会')).not.toBeInTheDocument();
  });

  it('中止になったイベントは中止と伝え、申し込みを勧めない', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...event, open_status: 'cancelled' });
    renderPage();
    expect(await screen.findByText('中止になったイベント')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'connpassで開催ページを見る' })).toBeInTheDocument();
  });

  it('コミュニティの情報が取得できなくても、イベントは見せる', async () => {
    vi.mocked(fetchGroups).mockRejectedValue(new Error('down'));
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: '忘年会2026' })).toBeInTheDocument();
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
