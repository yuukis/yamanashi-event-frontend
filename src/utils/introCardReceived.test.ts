import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import {
  MAX_RECEIVED_CARDS,
  RECEIVED_CARDS_STORAGE_KEY,
  addReceivedCard,
  buildReceivedCardPath,
  fetchIntroCard,
  fetchIntroCardWithRetry,
  findReceivedCard,
  formatCardDay,
  formatProfileLabel,
  formatReceivedAt,
  loadReceivedCards,
  normalizeCardCode,
  normalizeCardDay,
  parseCardContent,
  pickNextGroupEvents,
  removeReceivedCard,
} from './introCardReceived';
import type { ApiEvent } from '../types/events';

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  return { default: { ...actual.default, get: vi.fn() } };
});

const CONTENT = { name: 'やまなし', profileUrl: null, avatar: null, groups: ['g1'], events: ['e1'], place: null };

describe('normalizeCardCode', () => {
  it('accepts lower case and spaces', () => {
    expect(normalizeCardCode(' abc 234 ')).toBe('ABC234');
  });

  it('rejects codes of the wrong shape', () => {
    expect(normalizeCardCode('ABC23')).toBeNull();
    expect(normalizeCardCode('ABC231')).toBeNull();
    expect(normalizeCardCode('ABCI34')).toBeNull();
  });
});

describe('parseCardContent', () => {
  it('reads what sync-backend returns', () => {
    expect(parseCardContent({ version: 1, name: 'やまなし', profile_url: 'https://github.com/yamanashi', groups: ['g1'], events: ['e1'], place: 'p' }))
      .toEqual({ name: 'やまなし', profileUrl: 'https://github.com/yamanashi', avatar: null, groups: ['g1'], events: ['e1'], place: 'p' });
    expect(parseCardContent({ version: 1, groups: [], events: [] }))
      .toEqual({ name: null, profileUrl: null, avatar: null, groups: [], events: [], place: null });
  });

  it('drops a URL that is not safe to link to', () => {
    expect(parseCardContent({ version: 1, profile_url: 'javascript:alert(1)', groups: [], events: [] })?.profileUrl).toBeNull();
  });

  it('rejects broken content', () => {
    expect(parseCardContent(null)).toBeNull();
    expect(parseCardContent({ version: 2, groups: [], events: [] })).toBeNull();
    expect(parseCardContent({ version: 1, groups: ['1', '2', '3', '4', '5', '6'], events: [] })).toBeNull();
    expect(parseCardContent({ version: 1, groups: [1], events: [] })).toBeNull();
  });
});

describe('fetchIntroCard', () => {
  const get = vi.mocked(axios.get);

  beforeEach(() => {
    get.mockReset();
  });

  function httpError(status: number) {
    return Object.assign(new axios.AxiosError('error'), { response: { status } });
  }

  it('returns the card', async () => {
    get.mockResolvedValue({ data: { version: 1, groups: [], events: ['e1'] } });
    await expect(fetchIntroCard('ABC234')).resolves.toEqual({ kind: 'found', content: { name: null, profileUrl: null, avatar: null, groups: [], events: ['e1'], place: null } });
    expect(get).toHaveBeenCalledWith(expect.stringMatching(/\/card\/ABC234$/));
  });

  it('tells not found apart from failures worth retrying', async () => {
    get.mockRejectedValue(httpError(404));
    await expect(fetchIntroCard('ABC234')).resolves.toEqual({ kind: 'not-found' });
    get.mockRejectedValue(httpError(429));
    await expect(fetchIntroCard('ABC234')).resolves.toEqual({ kind: 'retryable', isRateLimited: true });
    get.mockRejectedValue(new Error('network'));
    await expect(fetchIntroCard('ABC234')).resolves.toEqual({ kind: 'retryable', isRateLimited: false });
  });

  it('asks once more after a short wait when the card is not found yet', async () => {
    get.mockRejectedValueOnce(httpError(404)).mockResolvedValueOnce({ data: { version: 1, groups: [], events: [] } });
    const wait = vi.fn(() => Promise.resolve());
    await expect(fetchIntroCardWithRetry('ABC234', wait)).resolves.toMatchObject({ kind: 'found' });
    expect(wait).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('gives up after the second miss', async () => {
    get.mockRejectedValue(httpError(404));
    await expect(fetchIntroCardWithRetry('ABC234', () => Promise.resolve())).resolves.toEqual({ kind: 'not-found' });
    expect(get).toHaveBeenCalledTimes(2);
  });
});

describe('received cards', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps cards newest first and finds them by code', () => {
    addReceivedCard('20261230', 'AAAAAA', CONTENT, new Date('2026-12-30T12:00:00Z'));
    addReceivedCard('20261230', 'BBBBBB', CONTENT, new Date('2026-12-30T13:00:00Z'));
    expect(loadReceivedCards().map((card) => card.code)).toEqual(['BBBBBB', 'AAAAAA']);
    expect(findReceivedCard('20261230', 'AAAAAA')?.receivedAt).toBe('2026-12-30T12:00:00.000Z');
    expect(findReceivedCard('20261230', 'CCCCCC')).toBeNull();
  });

  it('tells apart cards with the same code given out on different days, as codes are reused after they expire', () => {
    addReceivedCard('20260601', 'AAAAAA', CONTENT, new Date('2026-06-01T12:00:00Z'));
    addReceivedCard('20261230', 'AAAAAA', { ...CONTENT, name: 'ふじ' }, new Date('2026-12-30T12:00:00Z'));
    expect(loadReceivedCards()).toHaveLength(2);
    expect(findReceivedCard('20261230', 'AAAAAA')?.name).toBe('ふじ');
    expect(findReceivedCard('20260601', 'AAAAAA')?.name).toBe('やまなし');
  });

  it('fills in the day for cards kept by the earlier version, from when they were received', () => {
    window.localStorage.setItem(RECEIVED_CARDS_STORAGE_KEY, JSON.stringify({
      version: 1, cards: [{ ...CONTENT, avatar: undefined, code: 'AAAAAA', receivedAt: '2026-12-30T16:00:00Z' }],
    }));
    // 日本時間では 12/31 1:00
    expect(loadReceivedCards()[0].issuedOn).toBe('20261231');
  });

  it('keeps one entry per day and code', () => {
    addReceivedCard('20261230', 'AAAAAA', CONTENT, new Date('2026-12-30T12:00:00Z'));
    addReceivedCard('20261230', 'AAAAAA', { ...CONTENT, name: 'ふじ' }, new Date('2026-12-30T12:05:00Z'));
    expect(loadReceivedCards()).toHaveLength(1);
    expect(loadReceivedCards()[0].name).toBe('やまなし');
  });

  it('drops the oldest cards beyond the limit', () => {
    const chars = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
    // 重ならないコードで、古い順に1分ずつずらした200件
    const unique = Array.from({ length: MAX_RECEIVED_CARDS }, (_, i) => ({
      ...CONTENT,
      code: `${chars[i % 31]}${chars[Math.floor(i / 31)]}AAAA`,
      receivedAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    }));
    window.localStorage.setItem(RECEIVED_CARDS_STORAGE_KEY, JSON.stringify({ version: 1, cards: unique }));
    expect(loadReceivedCards()).toHaveLength(MAX_RECEIVED_CARDS);

    addReceivedCard('20261230', 'ZZZZZZ', CONTENT, new Date('2026-12-30T12:00:00Z'));
    const loaded = loadReceivedCards();
    expect(loaded).toHaveLength(MAX_RECEIVED_CARDS);
    expect(loaded[0].code).toBe('ZZZZZZ');
    expect(loaded.some((card) => card.code === unique[0].code)).toBe(false);
  });

  it('removes a card', () => {
    addReceivedCard('20261230', 'AAAAAA', CONTENT, new Date());
    removeReceivedCard('20261230/AAAAAA');
    expect(loadReceivedCards()).toEqual([]);
  });

  it('ignores broken data', () => {
    window.localStorage.setItem(RECEIVED_CARDS_STORAGE_KEY, '{broken');
    expect(loadReceivedCards()).toEqual([]);
    window.localStorage.setItem(RECEIVED_CARDS_STORAGE_KEY, JSON.stringify({ version: 1, cards: [{ code: 'x' }] }));
    expect(loadReceivedCards()).toEqual([]);
  });
});

describe('card days', () => {
  it('formats the day in Japan time', () => {
    expect(formatCardDay(new Date('2026-12-30T15:30:00Z'))).toBe('20261231');
  });

  it('accepts only real days', () => {
    expect(normalizeCardDay('20261231')).toBe('20261231');
    expect(normalizeCardDay('20260230')).toBeNull();
    expect(normalizeCardDay('2026-12-31')).toBeNull();
  });

  it('builds the path from the day and the code', () => {
    expect(buildReceivedCardPath('20261231', 'ABC234')).toBe('/card/20261231/ABC234');
  });
});

describe('pickNextGroupEvents', () => {
  const now = new Date('2026-12-30T12:00:00+09:00');
  function event(uid: string, startedAt: string, groupKey: string): ApiEvent {
    return { uid, title: uid, event_url: 'https://example.com', started_at: startedAt, ended_at: startedAt, updated_at: startedAt, open_status: 'open', group_key: groupKey };
  }

  it('picks the nearest upcoming event of each card community, in the card order', () => {
    const upcoming = [
      event('a2', '2027-02-01T13:00:00+09:00', 'a'),
      event('b1', '2027-01-05T13:00:00+09:00', 'b'),
      event('a1', '2027-01-10T13:00:00+09:00', 'a'),
      event('x1', '2027-01-01T13:00:00+09:00', 'x'),
    ];
    expect(pickNextGroupEvents(upcoming, ['a', 'b', 'c'], now).map((e) => e.uid)).toEqual(['a1', 'b1']);
  });

  it('skips the event already shown as the place', () => {
    const upcoming = [event('a1', '2027-01-10T13:00:00+09:00', 'a'), event('a2', '2027-02-01T13:00:00+09:00', 'a')];
    expect(pickNextGroupEvents(upcoming, ['a'], now, new Set(['a1'])).map((e) => e.uid)).toEqual(['a2']);
  });
});

describe('formatting', () => {
  it('shows the received time to the minute in Japan time', () => {
    expect(formatReceivedAt('2026-12-30T12:40:00Z')).toBe('12/30 21:40');
  });

  it('shows a profile URL without the scheme', () => {
    expect(formatProfileLabel('https://github.com/yamanashi/')).toBe('github.com/yamanashi');
    expect(formatProfileLabel('https://www.example.com')).toBe('example.com');
  });
});

describe('setReceivedCardPlaceTitle', () => {
  it('remembers the place name for the list', async () => {
    window.localStorage.clear();
    const { setReceivedCardPlaceTitle } = await import('./introCardReceived');
    addReceivedCard('20261230', 'AAAAAA', { ...CONTENT, place: 'p' }, new Date());
    setReceivedCardPlaceTitle('20261230/AAAAAA', '□□もくもく会 #41');
    expect(findReceivedCard('20261230', 'AAAAAA')?.placeTitle).toBe('□□もくもく会 #41');
  });
});

describe('received avatars', () => {
  const jpeg = `data:image/jpeg;base64,${btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))}`;

  it('reads a valid avatar from the card and ignores an unsafe one', () => {
    expect(parseCardContent({ version: 1, avatar: jpeg, groups: [], events: [] })?.avatar).toBe(jpeg);
    expect(parseCardContent({ version: 1, avatar: 'data:image/svg+xml;base64,PHN2Zz4=', groups: [], events: [] })?.avatar).toBeNull();
  });

  it('keeps the avatar out of localStorage', () => {
    window.localStorage.clear();
    addReceivedCard('20261230', 'AAAAAA', { ...CONTENT, avatar: jpeg }, new Date());
    expect(window.localStorage.getItem(RECEIVED_CARDS_STORAGE_KEY)).not.toContain('data:image');
    expect(findReceivedCard('20261230', 'AAAAAA')).not.toHaveProperty('avatar');
  });
});
