import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import {
  IntroCardIssueError,
  buildIntroCardPayload,
  buildIntroCardUrl,
  createIntroCardCode,
  formatPlaceTime,
  formatRemaining,
  getPlaceCandidates,
  getRemainingRatio,
} from './introCardShare';
import { EMPTY_INTRO_CARD } from './introCard';
import type { ApiEvent } from '../types/events';

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  return { default: { ...actual.default, post: vi.fn() } };
});

function event(uid: string, startedAt: string, endedAt: string, extra: Partial<ApiEvent> = {}): ApiEvent {
  return {
    uid,
    title: uid,
    event_url: 'https://example.com',
    started_at: startedAt,
    ended_at: endedAt,
    updated_at: startedAt,
    open_status: 'open',
    ...extra,
  };
}

describe('buildIntroCardPayload', () => {
  it('leaves out a missing name, URL and place instead of sending null', () => {
    expect(buildIntroCardPayload(EMPTY_INTRO_CARD, null)).toEqual({ version: 1, groups: [], events: [] });
  });

  it('sends the normalized name, a valid URL and the place', () => {
    const card = { ...EMPTY_INTRO_CARD, name: ' やま  なし ', profileUrl: 'https://github.com/yamanashi', groups: ['g'], events: ['e'] };
    expect(buildIntroCardPayload(card, 'p')).toEqual({
      version: 1, name: 'やま なし', profile_url: 'https://github.com/yamanashi', groups: ['g'], events: ['e'], place: 'p',
    });
  });

  it('drops a URL sync-backend would reject', () => {
    expect(buildIntroCardPayload({ ...EMPTY_INTRO_CARD, profileUrl: 'http://example.com' }, null)).not.toHaveProperty('profile_url');
  });
});

describe('buildIntroCardUrl', () => {
  it('points at /card/{day}/{code} on the site, as codes are reused after they expire', () => {
    expect(buildIntroCardUrl('20261231', 'ABC234')).toMatch(/\/card\/20261231\/ABC234$/);
  });
});

describe('createIntroCardCode', () => {
  const post = vi.mocked(axios.post);

  beforeEach(() => {
    post.mockReset();
  });

  it('returns the code, with the expiry counted on this device from when it was asked for', async () => {
    // サーバーの時計とずれていても、端末の時計で10分を数える
    post.mockResolvedValue({ data: { code: 'ABC234', expires_at: '2026-12-30T12:10:00Z' } });
    const requestedAt = new Date('2026-12-30T12:30:00Z').getTime();
    await expect(createIntroCardCode({ version: 1, groups: [], events: [] }, requestedAt)).resolves.toEqual({ code: 'ABC234', issuedOn: '20261230', expiresAt: '2026-12-30T12:40:00.000Z' });
    expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/card$/), { version: 1, groups: [], events: [] });
  });

  it('tells rate limiting apart from other failures', async () => {
    post.mockRejectedValue(Object.assign(new axios.AxiosError('limited'), { response: { status: 429 } }));
    await expect(createIntroCardCode({ version: 1, groups: [], events: [] })).rejects.toMatchObject({ isRateLimited: true });
    post.mockRejectedValue(new Error('network'));
    await expect(createIntroCardCode({ version: 1, groups: [], events: [] })).rejects.toMatchObject({ isRateLimited: false });
  });

  it('rejects an unexpected response', async () => {
    post.mockResolvedValue({ data: '<html>' });
    await expect(createIntroCardCode({ version: 1, groups: [], events: [] })).rejects.toBeInstanceOf(IntroCardIssueError);
  });
});

describe('getPlaceCandidates', () => {
  const now = new Date('2026-12-30T21:40:00+09:00');

  it('finds events from 1 hour before the start to 6 hours after the end, earliest first', () => {
    const candidates = getPlaceCandidates([
      event('soon', '2026-12-30T22:30:00+09:00', '2026-12-30T23:30:00+09:00'),
      event('live', '2026-12-30T18:30:00+09:00', '2026-12-30T22:00:00+09:00'),
      event('ended', '2026-12-30T13:00:00+09:00', '2026-12-30T17:00:00+09:00'),
      event('too-early', '2026-12-30T23:00:00+09:00', '2026-12-31T01:00:00+09:00'),
      event('too-late', '2026-12-30T10:00:00+09:00', '2026-12-30T15:30:00+09:00'),
    ], now);
    expect(candidates.map((c) => [c.event.uid, c.timing])).toEqual([['ended', 'ended'], ['live', 'live'], ['soon', 'soon']]);
  });

  it('includes the edges of the window', () => {
    expect(getPlaceCandidates([
      event('start-edge', '2026-12-30T22:40:00+09:00', '2026-12-30T23:40:00+09:00'),
      event('end-edge', '2026-12-30T13:00:00+09:00', '2026-12-30T15:40:00+09:00'),
    ], now)).toHaveLength(2);
  });

  it('leaves out cancelled events and events longer than 3 days', () => {
    expect(getPlaceCandidates([
      event('cancelled', '2026-12-30T18:30:00+09:00', '2026-12-30T22:00:00+09:00', { open_status: 'cancelled' }),
      event('long', '2026-12-20T10:00:00+09:00', '2027-01-10T18:00:00+09:00'),
    ], now)).toEqual([]);
  });

  it('keeps a party after midnight attached to the evening event', () => {
    const late = new Date('2026-12-31T02:30:00+09:00');
    expect(getPlaceCandidates([event('night', '2026-12-30T19:00:00+09:00', '2026-12-30T21:00:00+09:00')], late)).toHaveLength(1);
  });
});

describe('formatRemaining', () => {
  it('shows minutes and seconds until it expires', () => {
    expect(formatRemaining('2026-12-30T12:10:00Z', new Date('2026-12-30T12:00:28Z'))).toBe('9:32');
    expect(formatRemaining('2026-12-30T12:10:00Z', new Date('2026-12-30T12:09:59.5Z'))).toBe('0:01');
    expect(formatRemaining('2026-12-30T12:10:00Z', new Date('2026-12-30T12:10:00Z'))).toBeNull();
  });
});

describe('formatPlaceTime', () => {
  it('is the start time in Japan time', () => {
    expect(formatPlaceTime('2026-12-31T00:30:00+09:00')).toBe('00:30');
    expect(formatPlaceTime('2026-12-30T10:00:00Z')).toBe('19:00');
  });
});

describe('buildIntroCardPayload avatar', () => {
  const jpeg = `data:image/jpeg;base64,${btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))}`;

  it('sends a valid avatar and drops anything else', () => {
    expect(buildIntroCardPayload({ ...EMPTY_INTRO_CARD, avatar: jpeg }, null)).toHaveProperty('avatar', jpeg);
    expect(buildIntroCardPayload({ ...EMPTY_INTRO_CARD, avatar: 'data:image/svg+xml;base64,PHN2Zz4=' }, null)).not.toHaveProperty('avatar');
  });
});

describe('getRemainingRatio', () => {
  const now = new Date('2026-12-30T21:00:00+09:00');

  it('is the share of the ten minutes left, between 0 and 1', () => {
    expect(getRemainingRatio('2026-12-30T21:10:00+09:00', now)).toBe(1);
    expect(getRemainingRatio('2026-12-30T21:05:00+09:00', now)).toBe(0.5);
    expect(getRemainingRatio('2026-12-30T20:59:00+09:00', now)).toBe(0);
    expect(getRemainingRatio('2026-12-30T21:20:00+09:00', now)).toBe(1);
  });
});
