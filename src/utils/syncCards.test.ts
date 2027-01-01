import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildSyncCardsPayload, mergeSyncCards, parseSyncCards, SYNC_AVATAR_BUDGET } from './syncCards';
import { getReceivedAvatars, putReceivedAvatar, pruneReceivedAvatars } from './receivedAvatarStore';
import { loadIntroCard, saveIntroCard } from './introCardStore';
import { loadReceivedCards, type ReceivedCard } from './introCardReceived';
import { updateMarkedEventsData } from './markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA, markEvent } from './markedEvents';
import { subscribeIntroCardsChanged } from './introCardEvents';

vi.mock('./receivedAvatarStore', () => ({
  getReceivedAvatars: vi.fn(async () => new Map<string, string>()),
  putReceivedAvatar: vi.fn(async () => {}),
  pruneReceivedAvatars: vi.fn(async () => {}),
}));

const JPEG = `data:image/jpeg;base64,${btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))}`;
// 上限を確かめるための大きな画像(先頭のバイトは JPEG、長さは 16,384 文字ちょうど)
const BIG_JPEG = JPEG + 'A'.repeat(16 * 1024 - JPEG.length);

const CARD = { name: 'やまなし', profileUrl: 'https://example.com/me', avatar: JPEG, groups: ['g1'], events: ['e1'], seenMarkedUids: ['e1', 'e2'] };

function received(code: string, receivedAt: string, extra: Partial<ReceivedCard> = {}): ReceivedCard {
  return { code, issuedOn: '20261231', receivedAt, name: `名前${code}`, profileUrl: null, groups: [], events: [], place: null, ...extra };
}

// 番号から、名刺のコードの形(使える文字だけの6文字)を作る
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function codeOf(prefix: string, n: number): string {
  let rest = n;
  let code = '';
  for (let i = 0; i < 6 - prefix.length; i += 1) {
    code = CODE_CHARS[rest % CODE_CHARS.length] + code;
    rest = Math.floor(rest / CODE_CHARS.length);
  }
  return prefix + code;
}

function storeReceived(cards: ReceivedCard[]) {
  window.localStorage.setItem('yamanashi-event-hub.received-cards.v1', JSON.stringify({ version: 1, cards }));
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(getReceivedAvatars).mockReset().mockResolvedValue(new Map());
  vi.mocked(putReceivedAvatar).mockClear();
  vi.mocked(pruneReceivedAvatars).mockClear();
});

describe('buildSyncCardsPayload', () => {
  it('sends nothing when there are no name cards', async () => {
    expect(await buildSyncCardsPayload()).toEqual({});
  });

  it('sends my card and the received cards in the server shape', async () => {
    saveIntroCard(CARD);
    storeReceived([received('ABC234', '2026-12-31T03:00:00.000Z', { place: 'ev1', placeTitle: '山梨もくもく会' })]);

    const payload = await buildSyncCardsPayload();

    expect(payload.card).toEqual({
      name: 'やまなし', profile_url: 'https://example.com/me', avatar: JPEG, groups: ['g1'], events: ['e1'], seen_marked_uids: ['e1', 'e2'],
    });
    expect(payload.received_cards).toEqual([{
      code: 'ABC234', issued_on: '20261231', received_at: '2026-12-31T03:00:00.000Z', name: '名前ABC234',
      groups: [], events: [], place: 'ev1', place_title: '山梨もくもく会',
    }]);
  });

  it('sends only what was picked', async () => {
    saveIntroCard(CARD);
    storeReceived([received('ABC234', '2026-12-31T03:00:00.000Z')]);

    expect(await buildSyncCardsPayload({ card: false, received: true })).not.toHaveProperty('card');
    const onlyCard = await buildSyncCardsPayload({ card: true, received: false });
    expect(onlyCard).toHaveProperty('card');
    expect(onlyCard).not.toHaveProperty('received_cards');
  });

  it('sends received avatars newest first, only up to the size limit', async () => {
    const count = Math.floor(SYNC_AVATAR_BUDGET / BIG_JPEG.length) + 2;
    const cards = Array.from({ length: count }, (_, i) => received(codeOf('C', i), new Date(Date.UTC(2026, 11, 1) - i * 60000).toISOString()));
    storeReceived(cards);
    vi.mocked(getReceivedAvatars).mockResolvedValue(new Map(cards.map((card) => [`${card.issuedOn}/${card.code}`, BIG_JPEG])));

    const payload = await buildSyncCardsPayload();
    const withAvatar = payload.received_cards!.map((card) => card.avatar !== undefined);

    expect(withAvatar.filter(Boolean)).toHaveLength(Math.floor(SYNC_AVATAR_BUDGET / BIG_JPEG.length));
    expect(withAvatar.slice(0, 3)).toEqual([true, true, true]);
    expect(withAvatar[withAvatar.length - 1]).toBe(false);
  });

  it('waits until every avatar is read, so none is left out silently', async () => {
    storeReceived([received('ABC234', '2026-12-01T00:00:00.000Z')]);

    await buildSyncCardsPayload();

    expect(getReceivedAvatars).toHaveBeenCalledWith(expect.any(Array), { waitForAll: true });
  });
});

describe('parseSyncCards', () => {
  it('reads valid cards and drops broken received cards', () => {
    const result = parseSyncCards({
      card: { name: 'やまなし', groups: ['g1'], events: [], seen_marked_uids: [] },
      received_cards: [
        { code: 'ABC234', issued_on: '20261231', received_at: '2026-12-31T03:00:00.000Z', groups: [], events: [], avatar: JPEG },
        { code: 'abc234', issued_on: '20261231', received_at: '2026-12-31T03:00:00.000Z', groups: [], events: [] },
        { code: 'ABC235', issued_on: '20261332', received_at: '2026-12-31T03:00:00.000Z', groups: [], events: [] },
        { code: 'ABC236', issued_on: '20261231', received_at: 'きのう', groups: [], events: [] },
        { code: 'ABC237', issued_on: '20261231', received_at: '2026-12-31T03:00:00.000Z', groups: ['a', 'b', 'c', 'd', 'e', 'f'], events: [] },
      ],
    });

    expect(result.card).toMatchObject({ name: 'やまなし', profileUrl: '', avatar: '', groups: ['g1'] });
    expect(result.received).toHaveLength(1);
    expect(result.received[0]).toMatchObject({ card: { code: 'ABC234', name: null }, avatar: JPEG });
  });

  it('drops a card with hidden control characters in its name, and unsafe avatars', () => {
    const result = parseSyncCards({
      card: { name: 'や\u202Eまなし', avatar: 'data:image/svg+xml;base64,PHN2Zz4=', groups: [], events: [], seen_marked_uids: [] },
    });

    expect(result.card).toMatchObject({ name: '', avatar: '' });
  });

  it('ignores a card that is missing its lists', () => {
    expect(parseSyncCards({ card: { name: 'やまなし' } }).card).toBeNull();
  });
});

describe('mergeSyncCards', () => {
  it('replaces my card on this device with the one sent', () => {
    expect(mergeSyncCards({ card: CARD, received: [] })).toEqual({ isCardAdded: true, receivedAdded: 0 });
    expect(loadIntroCard()?.name).toBe('やまなし');

    expect(mergeSyncCards({ card: { ...CARD, name: 'ふじ' }, received: [] }).isCardAdded).toBe(true);
    expect(loadIntroCard()?.name).toBe('ふじ');
  });

  it('counts the stars on this device as already seen, so the card page does not add them to the card sent', () => {
    updateMarkedEventsData(() => markEvent(EMPTY_MARKED_EVENTS_DATA, 'x1', new Date('2026-12-01T00:00:00+09:00')));
    mergeSyncCards({ card: { ...CARD, seenMarkedUids: ['e1'] }, received: [] });
    expect(loadIntroCard()?.seenMarkedUids).toEqual(['e1', 'x1']);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
  });

  it('does not say the cards came in when they could not be saved', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    expect(mergeSyncCards({ card: CARD, received: [{ card: received('ABC234', '2026-12-31T03:00:00.000Z'), avatar: null }] }))
      .toEqual({ isCardAdded: false, receivedAdded: 0 });
    setItem.mockRestore();
  });

  it('tells the page that the cards changed, but only when something came in', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeIntroCardsChanged(listener);
    mergeSyncCards({ card: null, received: [] });
    expect(listener).not.toHaveBeenCalled();
    mergeSyncCards({ card: CARD, received: [] });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('keeps my card on this device when none is sent', () => {
    saveIntroCard(CARD);
    expect(mergeSyncCards({ card: null, received: [] }).isCardAdded).toBe(false);
    expect(loadIntroCard()?.name).toBe('やまなし');
  });

  it('adds received cards, keeps the ones already here, and sorts by when they were received', () => {
    storeReceived([received('ABC234', '2026-12-30T03:00:00.000Z', { name: 'この端末' })]);

    const result = mergeSyncCards({ card: null, received: [
      { card: received('ABC234', '2026-12-29T03:00:00.000Z', { name: '別の端末' }), avatar: null },
      { card: received('ABC235', '2026-12-31T03:00:00.000Z'), avatar: JPEG },
      { card: received('ABC236', '2026-12-01T03:00:00.000Z'), avatar: null },
    ] });

    expect(result).toEqual({ isCardAdded: false, receivedAdded: 2 });
    expect(loadReceivedCards().map((card) => card.name)).toEqual(['名前ABC235', 'この端末', '名前ABC236']);
    expect(putReceivedAvatar).toHaveBeenCalledWith('20261231/ABC235', JPEG);
  });

  it('keeps at most 200 received cards, dropping the oldest', () => {
    storeReceived(Array.from({ length: 200 }, (_, i) => received(codeOf('K', i), new Date(Date.UTC(2026, 11, 2) - i * 60000).toISOString())));

    const result = mergeSyncCards({ card: null, received: [
      { card: received('NEWNEW', '2026-12-31T03:00:00.000Z'), avatar: null },
      { card: received('OLDOLD', '2026-01-01T03:00:00.000Z'), avatar: null },
    ] });

    const cards = loadReceivedCards();
    expect(cards).toHaveLength(200);
    expect(cards[0].code).toBe('NEWNEW');
    expect(cards.some((card) => card.code === 'OLDOLD')).toBe(false);
    expect(result.receivedAdded).toBe(1);
  });
});
