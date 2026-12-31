import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import type { useToast } from '@chakra-ui/react';
import { MAX_SYNC_UIDS, createSyncCode, fetchSyncData, mergeSyncDataAndNotify } from './sync';
import { EMPTY_SYNC_CARDS } from './syncCards';
import { SYNC_ORIGIN } from './site';
import { updateMarkedEventsData } from './markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA, markEvent } from './markedEvents';

function makeToastSpy() {
  return vi.fn() as unknown as ReturnType<typeof useToast>;
}

vi.mock('axios');

describe('createSyncCode', () => {
  beforeEach(() => {
    vi.mocked(axios.post).mockReset();
  });

  it('posts the uids and returns the issued code', async () => {
    vi.mocked(axios.post).mockResolvedValue({
      data: { code: 'A3K9P2', expires_at: '2026-07-18T20:33:37+09:00' },
    });

    const result = await createSyncCode(['e1', 'e2']);

    expect(axios.post).toHaveBeenCalledWith(`${SYNC_ORIGIN}/sync`, { version: 2, uids: ['e1', 'e2'] });
    expect(result).toEqual({ code: 'A3K9P2', expiresAt: '2026-07-18T20:33:37+09:00' });
  });

  it('leaves out uids the server would reject, so the rest can still be sent', async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: { code: 'A3K9P2', expires_at: '2026-07-18T20:33:37+09:00' } });

    await createSyncCode(['e1', '', 'a\nb', 'a'.repeat(201), 'constructor', 'e2']);

    expect(axios.post).toHaveBeenCalledWith(`${SYNC_ORIGIN}/sync`, { version: 2, uids: ['e1', 'e2'] });
  });

  it('keeps the newest uids when there are more than the server accepts', async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: { code: 'A3K9P2', expires_at: '2026-07-18T20:33:37+09:00' } });
    const uids = Array.from({ length: MAX_SYNC_UIDS + 1 }, (_, i) => `e${i}`);

    await createSyncCode(uids);

    expect(axios.post).toHaveBeenCalledWith(`${SYNC_ORIGIN}/sync`, { version: 2, uids: uids.slice(1) });
  });

  it('throws a user-facing error when the request fails', async () => {
    vi.mocked(axios.post).mockRejectedValue(new Error('network error'));

    await expect(createSyncCode(['e1'])).rejects.toThrow('コードの発行に失敗しました。しばらくしてから再度お試しください。');
  });

  it('throws when the response does not include a code', async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: { expires_at: '2026-07-18T20:33:37+09:00' } });

    await expect(createSyncCode(['e1'])).rejects.toThrow('コードの発行に失敗しました。しばらくしてから再度お試しください。');
  });

  it('throws when the response does not include an expiry', async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: { code: 'A3K9P2' } });

    await expect(createSyncCode(['e1'])).rejects.toThrow('コードの発行に失敗しました。しばらくしてから再度お試しください。');
  });
});

describe('fetchSyncData', () => {
  beforeEach(() => {
    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.isAxiosError).mockReset();
  });

  it('requests the code endpoint and returns the uids', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: { version: 1, uids: ['e1', 'e2'] } });

    const result = await fetchSyncData('a3k9p2');

    expect(axios.get).toHaveBeenCalledWith(`${SYNC_ORIGIN}/sync/a3k9p2`);
    expect(result).toEqual({ uids: ['e1', 'e2'], cards: EMPTY_SYNC_CARDS });
  });

  it('leaves out malformed uids', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: { version: 1, uids: ['e1', '', 'a\nb', 'a'.repeat(201), 'e2'] } });

    expect((await fetchSyncData('a3k9p2')).uids).toEqual(['e1', 'e2']);
  });

  it('reads the name cards sent with version 2', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: {
      version: 2,
      uids: [],
      card: { name: 'やまなし', groups: ['g1'], events: ['e1'], seen_marked_uids: ['e1'] },
      received_cards: [{ code: 'ABC234', issued_on: '20261231', received_at: '2026-12-31T03:00:00.000Z', name: 'ふじ', groups: [], events: [] }],
    } });

    const result = await fetchSyncData('a3k9p2');

    expect(result.cards.card).toMatchObject({ name: 'やまなし', groups: ['g1'], seenMarkedUids: ['e1'] });
    expect(result.cards.received.map(({ card }) => card.name)).toEqual(['ふじ']);
  });

  it('throws an expiry-specific error on 404', async () => {
    vi.mocked(axios.isAxiosError).mockReturnValue(true);
    vi.mocked(axios.get).mockRejectedValue({ response: { status: 404 } });

    await expect(fetchSyncData('a3k9p2')).rejects.toThrow('コードが見つからないか、有効期限が切れています。もう一度発行し直してください。');
  });

  it('throws a generic error on other request failures', async () => {
    vi.mocked(axios.isAxiosError).mockReturnValue(false);
    vi.mocked(axios.get).mockRejectedValue(new Error('network error'));

    await expect(fetchSyncData('a3k9p2')).rejects.toThrow('データの取得に失敗しました。しばらくしてから再度お試しください。');
  });

  it('throws when the response does not match the expected envelope', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: { version: 3, uids: ['e1'] } });

    await expect(fetchSyncData('a3k9p2')).rejects.toThrow('同期データの形式が不正です。');
  });

  it('throws when uids contains a non-string entry', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: { version: 1, uids: ['e1', 42] } });

    await expect(fetchSyncData('a3k9p2')).rejects.toThrow('同期データの形式が不正です。');
  });

  it.each(['__proto__', 'constructor', 'prototype'])(
    'throws when uids contains the unsafe key "%s"',
    async (unsafeKey) => {
      vi.mocked(axios.get).mockResolvedValue({ data: { version: 1, uids: ['e1', unsafeKey] } });

      await expect(fetchSyncData('a3k9p2')).rejects.toThrow('同期データの形式が不正です。');
    },
  );
});

describe('mergeSyncDataAndNotify', () => {
  beforeEach(() => {
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    window.localStorage.removeItem('yamanashi-event-hub.intro-card.v1');
    window.localStorage.removeItem('yamanashi-event-hub.received-cards.v1');
  });

  it('tells what came in, stars and name cards together', () => {
    const toast = makeToastSpy();
    const card = { name: 'やまなし', profileUrl: '', avatar: '', groups: [], events: [], seenMarkedUids: [] };
    const received = { code: 'ABC234', issuedOn: '20261231', receivedAt: '2026-12-31T03:00:00.000Z', name: 'ふじ', profileUrl: null, groups: [], events: [], place: null };

    mergeSyncDataAndNotify({ uids: ['e1'], cards: { card, received: [{ card: received, avatar: null }] } }, toast);

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '星 1件・自分の名刺・もらった名刺 1枚を取り込みました' }));
  });

  it('reports the number of distinct uids actually added', () => {
    const toast = makeToastSpy();

    mergeSyncDataAndNotify({ uids: ['e1', 'e2'], cards: EMPTY_SYNC_CARDS }, toast);

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '星 2件を取り込みました' }));
  });

  it('does not over-count when the uids array contains duplicates', () => {
    const toast = makeToastSpy();

    mergeSyncDataAndNotify({ uids: ['e1', 'e1', 'e2'], cards: EMPTY_SYNC_CARDS }, toast);

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '星 2件を取り込みました' }));
  });

  it('reports the already-synced message when every uid is already marked', () => {
    updateMarkedEventsData((previous) => markEvent(previous, 'e1', new Date('2026-01-01T00:00:00+09:00')));
    const toast = makeToastSpy();

    mergeSyncDataAndNotify({ uids: ['e1'], cards: EMPTY_SYNC_CARDS }, toast);

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'この端末にはすでにすべての記録があります' }));
  });
});
