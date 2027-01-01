import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithChakra } from '../test/test-utils';
import SyncPage from './SyncPage';
import { getMarkedEventsSnapshot, updateMarkedEventsData } from '../utils/markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA, markEvent } from '../utils/markedEvents';
import { createSyncCode, fetchSyncData } from '../utils/sync';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));

const syncOrigin = vi.hoisted(() => ({ SYNC_API_ORIGIN: 'https://sync.example.test' as string | null }));
vi.mock('../utils/syncOrigin', () => syncOrigin);

vi.mock('../utils/sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/sync')>()),
  createSyncCode: vi.fn(),
  fetchSyncData: vi.fn(),
}));

const NOW = new Date('2026-12-31T12:00:00+09:00');
const CARD = { version: 1, name: 'やまなし', profileUrl: '', avatar: '', groups: [], events: [], seenMarkedUids: [] };
const RECEIVED = { code: 'ABC234', issuedOn: '20261231', receivedAt: '2026-12-31T03:00:00.000Z', name: 'ふじ', profileUrl: null, groups: [], events: [], place: null };

function sendList() {
  return within(screen.getByRole('region', { name: 'この端末から送る' }));
}

describe('SyncPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    syncOrigin.SYNC_API_ORIGIN = 'https://sync.example.test';
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(createSyncCode).mockReset();
    vi.mocked(fetchSyncData).mockReset();
  });

  it('shows what will be sent, leaving out what this device does not have', () => {
    updateMarkedEventsData((previous) => markEvent(markEvent(previous, 'e1', NOW), 'e2', NOW));
    window.localStorage.setItem('yamanashi-event-hub.received-cards.v1', JSON.stringify({ version: 1, cards: [RECEIVED] }));
    renderWithChakra(<SyncPage />);

    const rows = sendList().getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toEqual(['星2件', 'もらった名刺1枚']);
    expect(screen.getByRole('button', { name: 'QR コードを出す' })).toBeEnabled();
  });

  it('shows the name of the person\'s own card', () => {
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify(CARD));
    renderWithChakra(<SyncPage />);

    expect(sendList().getByText('やまなし')).toBeInTheDocument();
  });

  it('cannot send when there is nothing on this device', () => {
    renderWithChakra(<SyncPage />);

    expect(screen.getByText('送る記録がありません')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'QR コードを出す' })).toBeDisabled();
  });

  it('issues a code for the stars and name cards, and shows the QR code and the code', async () => {
    const user = userEvent.setup();
    updateMarkedEventsData((previous) => markEvent(previous, 'e1', NOW));
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify(CARD));
    vi.mocked(createSyncCode).mockResolvedValue({ code: 'XM3QY6', expiresAt: '2026-12-31T12:10:00+09:00' });
    renderWithChakra(<SyncPage />);

    await user.click(screen.getByRole('button', { name: 'QR コードを出す' }));

    expect(await screen.findByTestId('sync-code')).toHaveTextContent('XM3QY6');
    expect(createSyncCode).toHaveBeenCalledWith(['e1'], expect.objectContaining({ card: expect.objectContaining({ name: 'やまなし' }) }));
    expect(screen.queryByRole('button', { name: 'QR コードを出す' })).not.toBeInTheDocument();
  });

  it('sends only what stays checked, and cannot send when nothing is checked', async () => {
    const user = userEvent.setup();
    updateMarkedEventsData((previous) => markEvent(previous, 'e1', NOW));
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify(CARD));
    vi.mocked(createSyncCode).mockResolvedValue({ code: 'XM3QY6', expiresAt: '2026-12-31T12:10:00+09:00' });
    renderWithChakra(<SyncPage />);

    await user.click(screen.getByRole('checkbox', { name: /自分の名刺/ }));
    await user.click(screen.getByRole('button', { name: 'QR コードを出す' }));
    await screen.findByTestId('sync-code');
    expect(createSyncCode).toHaveBeenCalledWith(['e1'], {});

    // 選び直すと、出したコードは消えて出し直しになる
    await user.click(screen.getByRole('checkbox', { name: /星/ }));
    expect(screen.queryByTestId('sync-code')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'QR コードを出す' })).toBeDisabled();
  });

  it('does not let the choice change while the code is being issued', async () => {
    const user = userEvent.setup();
    updateMarkedEventsData((previous) => markEvent(previous, 'e1', NOW));
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify(CARD));
    let finish: (value: { code: string; expiresAt: string }) => void = () => {};
    vi.mocked(createSyncCode).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderWithChakra(<SyncPage />);

    await user.click(screen.getByRole('button', { name: 'QR コードを出す' }));

    await waitFor(() => expect(screen.getByRole('checkbox', { name: /自分の名刺/ })).toBeDisabled());
    finish({ code: 'XM3QY6', expiresAt: '2026-12-31T12:10:00+09:00' });
    expect(await screen.findByTestId('sync-code')).toHaveTextContent('XM3QY6');
    expect(screen.getByRole('checkbox', { name: /自分の名刺/ })).toBeEnabled();
  });

  it('does not take in a code while a code is being issued', async () => {
    const user = userEvent.setup();
    updateMarkedEventsData((previous) => markEvent(previous, 'e1', NOW));
    vi.mocked(createSyncCode).mockReturnValue(new Promise(() => {}));
    renderWithChakra(<SyncPage />);

    await user.type(screen.getByRole('textbox', { name: 'コード' }), 'XM3QY6');
    await user.click(screen.getByRole('button', { name: 'QR コードを出す' }));

    await waitFor(() => expect(screen.getByRole('button', { name: '取り込む' })).toBeDisabled());
    await user.type(screen.getByRole('textbox', { name: 'コード' }), '{Enter}');
    expect(fetchSyncData).not.toHaveBeenCalled();
  });

  it('sends no stars when they are unchecked', async () => {
    const user = userEvent.setup();
    updateMarkedEventsData((previous) => markEvent(previous, 'e1', NOW));
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify(CARD));
    vi.mocked(createSyncCode).mockResolvedValue({ code: 'XM3QY6', expiresAt: '2026-12-31T12:10:00+09:00' });
    renderWithChakra(<SyncPage />);

    await user.click(screen.getByRole('checkbox', { name: /星/ }));
    await user.click(screen.getByRole('button', { name: 'QR コードを出す' }));

    await screen.findByTestId('sync-code');
    expect(createSyncCode).toHaveBeenCalledWith([], expect.objectContaining({ card: expect.objectContaining({ name: 'やまなし' }) }));
  });

  it('shows the error when issuing fails', async () => {
    const user = userEvent.setup();
    updateMarkedEventsData((previous) => markEvent(previous, 'e1', NOW));
    vi.mocked(createSyncCode).mockRejectedValue(new Error('コードの発行に失敗しました。しばらくしてから再度お試しください。'));
    renderWithChakra(<SyncPage />);

    await user.click(screen.getByRole('button', { name: 'QR コードを出す' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('コードの発行に失敗しました。');
  });

  it('takes in a typed code and updates what this device has', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchSyncData).mockResolvedValue({ uids: ['e1'], cards: { card: null, received: [{ card: RECEIVED, avatar: null }] } });
    renderWithChakra(<SyncPage />);

    await user.type(screen.getByRole('textbox', { name: 'コード' }), 'xm3qy6');
    await user.click(screen.getByRole('button', { name: '取り込む' }));

    await waitFor(() => expect(sendList().getAllByRole('listitem').map((row) => row.textContent)).toEqual(['星1件', 'もらった名刺1枚']));
    expect(fetchSyncData).toHaveBeenCalledWith('XM3QY6');
    expect(getMarkedEventsSnapshot().records.e1).toBeDefined();
    expect(screen.getByRole('textbox', { name: 'コード' })).toHaveValue('');
  });

  it('shows the error when the code is not found', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchSyncData).mockRejectedValue(new Error('コードが見つからないか、有効期限が切れています。もう一度発行し直してください。'));
    renderWithChakra(<SyncPage />);

    await user.type(screen.getByRole('textbox', { name: 'コード' }), 'ZZZZZZ');
    await user.click(screen.getByRole('button', { name: '取り込む' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('コードが見つからないか');
    expect(fetchSyncData).toHaveBeenCalledTimes(1);
  });

  it('cannot clear when this device has nothing but the notification record', () => {
    window.localStorage.setItem('yamanashi-event-hub.new-event-tracking.v1', '{}');
    renderWithChakra(<SyncPage />);

    expect(screen.getByRole('button', { name: 'すべて消す' })).toBeDisabled();
  });

  it('clears everything this site left on the device after asking, and reloads', async () => {
    const user = userEvent.setup();
    const reload = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload });
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify(CARD));
    window.localStorage.setItem('yamanashi-event-hub.recap-name.v1', 'やまなし');
    window.localStorage.setItem('other-site', 'keep');
    window.sessionStorage.setItem('yamanashi-event-hub.recap-return-year', '2026');
    renderWithChakra(<SyncPage />);

    await user.click(screen.getByRole('button', { name: 'すべて消す' }));
    // 窓でやめると何も消えない
    await user.click(await screen.findByRole('button', { name: 'やめる' }));
    expect(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'すべて消す' }));
    await user.click(await screen.findByRole('button', { name: '消す' }));

    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')).toBeNull();
    expect(window.localStorage.getItem('yamanashi-event-hub.recap-name.v1')).toBeNull();
    expect(window.localStorage.getItem('other-site')).toBe('keep');
    expect(window.sessionStorage.getItem('yamanashi-event-hub.recap-return-year')).toBeNull();
    vi.restoreAllMocks();
  });

  it('tells once that the records were cleared, after reloading', async () => {
    window.sessionStorage.setItem('yamanashi-event-hub.device-cleared', 'done');
    renderWithChakra(<SyncPage />);

    expect(await screen.findByText('この端末の記録を消しました')).toBeInTheDocument();
    expect(window.sessionStorage.getItem('yamanashi-event-hub.device-cleared')).toBeNull();
  });

  it('can still clear the records when syncing is not available', () => {
    syncOrigin.SYNC_API_ORIGIN = null;
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify(CARD));
    renderWithChakra(<SyncPage />);

    expect(screen.queryByRole('region', { name: 'この端末から送る' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'すべて消す' })).toBeEnabled();
  });

  it('tells that the avatars are left when they could not be deleted', async () => {
    window.sessionStorage.setItem('yamanashi-event-hub.device-cleared', 'avatarsLeft');
    renderWithChakra(<SyncPage />);

    expect(await screen.findByText('もらった名刺の画像を消せませんでした')).toBeInTheDocument();
    expect(screen.queryByText('この端末の記録を消しました')).not.toBeInTheDocument();
  });
});
