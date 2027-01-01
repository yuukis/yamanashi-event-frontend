import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderWithChakra } from '../test/test-utils';
import type { ApiEvent, ApiGroup } from '../types/events';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));

const fetchEvent = vi.fn();
const fetchGroups = vi.fn();
const fetchUpcomingEvents = vi.fn();
vi.mock('../utils/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/api')>()),
  fetchEvent: (uid: string) => fetchEvent(uid),
  fetchGroups: () => fetchGroups(),
  fetchUpcomingEvents: () => fetchUpcomingEvents(),
}));

const fetchIntroCardWithRetry = vi.fn();
vi.mock('../utils/introCardReceived', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/introCardReceived')>()),
  fetchIntroCardWithRetry: (code: string) => fetchIntroCardWithRetry(code),
}));

function event(uid: string, title: string, startedAt: string, endedAt: string, groupKey: string, extra: Partial<ApiEvent> = {}): ApiEvent {
  return { uid, title, event_url: 'https://example.com', started_at: startedAt, ended_at: endedAt, updated_at: startedAt, open_status: 'close', group_key: groupKey, ...extra };
}

const HOUR = 60 * 60 * 1000;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const PAST = event('e1', '○○勉強会 #23', '2026-12-12T13:00:00+09:00', '2026-12-12T17:00:00+09:00', 'a', { keywords: ['Python', 'LT'] });
const LIVE = event('p1', '□□もくもく会 #41', iso(-2 * HOUR), iso(HOUR), 'a', { open_status: 'open' });
const NEXT = event('n1', '○○勉強会 #24', iso(10 * 24 * HOUR), iso(10 * 24 * HOUR + 3 * HOUR), 'a', { open_status: 'open' });
const GROUPS: ApiGroup[] = [{ key: 'a', title: '○○勉強会' }];
const CONTENT = { name: 'やまなし', profileUrl: 'https://github.com/yamanashi', avatar: null, groups: ['a'], events: ['e1'], place: 'p1' };

async function renderAt(path: string) {
  vi.resetModules();
  const { default: CardView } = await import('./CardView');
  return renderWithChakra(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={'/card/:issuedOn/:code'} element={<CardView />} />
        <Route path={'/cards'} element={<div>もらったカードの一覧</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CardView', () => {
  beforeEach(() => {
    window.localStorage.clear();
    const byUid: Record<string, ApiEvent> = { e1: PAST, p1: LIVE };
    fetchEvent.mockImplementation(async (uid: string) => (byUid[uid] ? { event: byUid[uid], lastModified: null } : null));
    fetchGroups.mockResolvedValue(GROUPS);
    fetchUpcomingEvents.mockResolvedValue({ events: [LIVE, NEXT], lastModified: null });
    fetchIntroCardWithRetry.mockReset();
    fetchIntroCardWithRetry.mockResolvedValue({ kind: 'found', content: CONTENT });
  });

  it('shows the card with the place, communities, recent and next events', async () => {
    await renderAt('/card/20261231/ABC234');

    expect(await screen.findByText('やまなし')).toBeInTheDocument();
    expect(await screen.findByText(/□□もくもく会 #41 の会場でもらいました$/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /github\.com\/yamanashi/ })).toHaveAttribute('href', 'https://github.com/yamanashi');
    expect(screen.getByRole('heading', { name: 'いっしょに参加したイベント' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '□□もくもく会 #41 の星', pressed: false })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '○○勉強会' })).toHaveAttribute('href', '/groups/a');
    expect(screen.getByText('○○勉強会 #23')).toBeInTheDocument();
    expect(screen.getByText('Python')).toBeInTheDocument();
    // 次の会には、場所として出した会は入れない
    expect(screen.getByRole('button', { name: '○○勉強会 #24 の星', pressed: false })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /自分の名刺を作る/ })).toHaveAttribute('href', '/card');
    // 初めて見る人も、紹介文や下のリンクからサイトの中へ進める
    expect(screen.getByRole('link', { name: '開催予定を見る' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'トップへ' })).toHaveAttribute('href', '/');
  });

  it('lists recent events newest first, whatever order they were sent in', async () => {
    const OLDER = event('e0', '○○勉強会 #22', '2026-11-14T13:00:00+09:00', '2026-11-14T17:00:00+09:00', 'a');
    fetchEvent.mockImplementation(async (uid: string) => ({ event: { e0: OLDER, e1: PAST, p1: LIVE }[uid], lastModified: null }));
    fetchIntroCardWithRetry.mockResolvedValue({ kind: 'found', content: { ...CONTENT, events: ['e0', 'e1'] } });
    await renderAt('/card/20261231/ABC234');

    const newer = await screen.findByText('○○勉強会 #23');
    const older = screen.getByText('○○勉強会 #22');
    expect(newer.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('stars an event from the card', async () => {
    const user = userEvent.setup();
    await renderAt('/card/20261231/ABC234');

    await user.click(await screen.findByRole('button', { name: '○○勉強会 #24 の星', pressed: false }));

    expect(screen.getByRole('button', { name: '○○勉強会 #24 の星', pressed: true })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('yamanashi-event-hub.marked-events.v1') ?? '{}').records).toHaveProperty('n1');
  });

  it('keeps the card and opens it again without asking the server', async () => {
    const { unmount } = await renderAt('/card/20261231/ABC234');
    await screen.findByText('やまなし');
    unmount();

    fetchIntroCardWithRetry.mockResolvedValue({ kind: 'not-found' });
    await renderAt('/card/20261231/abc234');
    expect(await screen.findByText('やまなし')).toBeInTheDocument();
    expect(fetchIntroCardWithRetry).toHaveBeenCalledTimes(1);
  });

  it('asks the server again for the same code given out on another day, as codes are reused', async () => {
    const { unmount } = await renderAt('/card/20260601/ABC234');
    await screen.findByText('やまなし');
    unmount();

    fetchIntroCardWithRetry.mockResolvedValue({ kind: 'found', content: { ...CONTENT, name: 'ふじ' } });
    await renderAt('/card/20261231/ABC234');
    expect(await screen.findByText('ふじ')).toBeInTheDocument();
    expect(fetchIntroCardWithRetry).toHaveBeenCalledTimes(2);
  });

  it('cannot read a path with a day that does not exist', async () => {
    await renderAt('/card/20261332/ABC234');
    expect(await screen.findByText('この名刺は読めなくなりました')).toBeInTheDocument();
    expect(fetchIntroCardWithRetry).not.toHaveBeenCalled();
  });

  it('hides "いっしょに参加したイベント" once the place window has passed', async () => {
    fetchEvent.mockImplementation(async (uid: string) => ({
      event: uid === 'p1' ? { ...LIVE, started_at: iso(-30 * HOUR), ended_at: iso(-26 * HOUR) } : PAST,
      lastModified: null,
    }));
    await renderAt('/card/20261231/ABC234');

    expect(await screen.findByText(/□□もくもく会 #41 の会場でもらいました$/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'いっしょに参加したイベント' })).not.toBeInTheDocument();
  });

  it('says the card can no longer be read without a retry button', async () => {
    fetchIntroCardWithRetry.mockResolvedValue({ kind: 'not-found' });
    await renderAt('/card/20261231/ABC234');

    expect(await screen.findByRole('heading', { name: 'この名刺は読めなくなりました' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'もう一度読む' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'もらった名刺' })).toHaveAttribute('href', '/cards');
  });

  it('offers to read again when rate limited', async () => {
    const user = userEvent.setup();
    fetchIntroCardWithRetry.mockResolvedValueOnce({ kind: 'retryable', isRateLimited: true });
    await renderAt('/card/20261231/ABC234');

    await user.click(await screen.findByRole('button', { name: 'もう一度読む' }));

    expect(await screen.findByText('やまなし')).toBeInTheDocument();
  });

  it('asks before removing the card, and keeps it when the person backs out', async () => {
    const user = userEvent.setup();
    await renderAt('/card/20261231/ABC234');

    await user.click(await screen.findByRole('button', { name: 'この名刺を消す' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'やまなし さんの名刺を消しますか？' });
    await user.click(within(dialog).getByRole('button', { name: 'やめる' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByText('やまなし')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('yamanashi-event-hub.received-cards.v1') ?? '{}').cards).toHaveLength(1);
  });

  it('removes the card once confirmed and goes to the list', async () => {
    const user = userEvent.setup();
    await renderAt('/card/20261231/ABC234');

    await user.click(await screen.findByRole('button', { name: 'この名刺を消す' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '消す' }));

    expect(await screen.findByText('もらったカードの一覧')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('yamanashi-event-hub.received-cards.v1') ?? '{}').cards).toEqual([]);
  });
});
