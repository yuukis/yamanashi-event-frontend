import { describe, it, expect } from 'vitest';
import { findLiveMarkedEvent, formatLatestReceived, getBannerCardOwner, getBannerCardState } from './introCardBanner';
import { EMPTY_INTRO_CARD } from './introCard';
import type { ApiEvent } from '../types/events';
import type { ReceivedCard } from './introCardReceived';

function event(uid: string, startedAt: string, endedAt: string, extra: Partial<ApiEvent> = {}): ApiEvent {
  return {
    uid,
    title: `${uid} の会`,
    event_url: 'https://example.com',
    started_at: startedAt,
    ended_at: endedAt,
    updated_at: startedAt,
    open_status: 'open',
    ...extra,
  };
}

const NOW = new Date('2026-12-27T15:00:00+09:00');
const PAST_A = event('a', '2026-12-06T13:00:00+09:00', '2026-12-06T17:00:00+09:00');
const PAST_B = event('b', '2026-12-12T13:00:00+09:00', '2026-12-12T17:00:00+09:00');
const PAST_C = event('c', '2026-12-20T13:00:00+09:00', '2026-12-20T17:00:00+09:00');
const PAST_D = event('d', '2026-11-20T13:00:00+09:00', '2026-11-20T17:00:00+09:00');
const LIVE = event('live', '2026-12-27T13:30:00+09:00', '2026-12-27T17:00:00+09:00');
const FUTURE = event('future', '2027-01-16T13:00:00+09:00', '2027-01-16T17:00:00+09:00');
const EVENTS = [PAST_A, PAST_B, PAST_C, PAST_D, LIVE, FUTURE];

describe('getBannerCardState', () => {
  it('shows the three latest starred events that have started to someone without a card', () => {
    const state = getBannerCardState(null, new Set(['a', 'b', 'c', 'd', 'future']), EVENTS, NOW);
    expect(state).toEqual({
      kind: 'new',
      events: [
        { uid: 'c', date: '12/20', title: 'c の会' },
        { uid: 'b', date: '12/12', title: 'b の会' },
        { uid: 'a', date: '12/6', title: 'a の会' },
      ],
    });
  });

  it('shows only lines (no events) to someone without stars', () => {
    expect(getBannerCardState(null, new Set(), EVENTS, NOW)).toEqual({ kind: 'new', events: [] });
  });

  it('shows the events on the card, newest first, and skips events the top page did not load', () => {
    const card = { ...EMPTY_INTRO_CARD, name: '山梨 太郎', events: ['a', 'missing', 'b'] };
    const state = getBannerCardState(card, new Set(), EVENTS, NOW);
    expect(state.kind).toBe('made');
    expect(state.events.map((item) => item.uid)).toEqual(['b', 'a']);
    expect(state.kind === 'made' && state.livePlace).toBeNull();
  });

  it('names a starred event that is on now as the place to show the card', () => {
    const card = { ...EMPTY_INTRO_CARD, name: '山梨 太郎' };
    const state = getBannerCardState(card, new Set(['live']), EVENTS, NOW);
    expect(state.kind === 'made' && state.livePlace?.uid).toBe('live');
  });
});

describe('findLiveMarkedEvent', () => {
  it('ignores events that are on now but not starred', () => {
    expect(findLiveMarkedEvent(new Set(['a']), EVENTS, NOW)).toBeNull();
  });

  it('picks the earliest start when several starred events are on', () => {
    const earlier = event('earlier', '2026-12-27T10:00:00+09:00', '2026-12-27T12:00:00+09:00');
    expect(findLiveMarkedEvent(new Set(['live', 'earlier']), [LIVE, earlier], NOW)?.uid).toBe('earlier');
  });

  it('ignores cancelled events', () => {
    const cancelled = { ...LIVE, uid: 'cancelled', open_status: 'cancelled' } as ApiEvent;
    expect(findLiveMarkedEvent(new Set(['cancelled']), [cancelled], NOW)).toBeNull();
  });
});

describe('getBannerCardOwner', () => {
  it('uses the name, or あなた when the card has no name', () => {
    expect(getBannerCardOwner('山梨 太郎')).toBe('山梨 太郎');
    expect(getBannerCardOwner('  ')).toBe('あなた');
  });
});

describe('formatLatestReceived', () => {
  const base: ReceivedCard = { code: 'ABC234', issuedOn: '20261227', name: '甲府 花子', profileUrl: null, groups: [], events: [], place: 'live', placeTitle: '甲斐国もくもく会 #34', receivedAt: '2026-12-27T15:00:00+09:00' };

  it('shows who, when and where', () => {
    expect(formatLatestReceived(base)).toBe('最近: 甲府 花子 · 12/27 甲斐国もくもく会 #34');
  });

  it('falls back when the name or the place is unknown', () => {
    expect(formatLatestReceived({ ...base, name: null, placeTitle: undefined })).toBe('最近: なまえなし · 12/27');
  });
});
