import { describe, it, expect } from 'vitest';
import {
  EMPTY_INTRO_CARD,
  applyNewMarkedEvents,
  buildInitialIntroCard,
  dropUnknownCardItems,
  formatCardEventDate,
  getCardEventDateParts,
  isValidProfileUrl,
  limitIntroCardNameInput,
  normalizeIntroCardName,
  sortCardEvents,
  toggleLimited,
} from './introCard';
import type { ApiEvent } from '../types/events';

function event(uid: string, startedAt: string, groupKey: string | null, extra: Partial<ApiEvent> = {}): ApiEvent {
  return {
    uid,
    title: uid,
    event_url: 'https://example.com',
    started_at: startedAt,
    ended_at: startedAt,
    updated_at: startedAt,
    open_status: 'close',
    group_key: groupKey,
    ...extra,
  };
}

const NOW = new Date('2026-12-30T12:00:00+09:00');

describe('normalizeIntroCardName', () => {
  it('trims, collapses spaces and counts code points', () => {
    expect(normalizeIntroCardName('  やま  なし ')).toBe('やま なし');
    expect(normalizeIntroCardName('😀'.repeat(25))).toBe('😀'.repeat(20));
  });
});

describe('normalizeIntroCardName with invisible characters', () => {
  it('drops characters the server refuses, such as direction marks copied from a profile', () => {
    expect(normalizeIntroCardName('やまなし\u200E')).toBe('やまなし');
    expect(normalizeIntroCardName('\u202Eやま\u0007なし')).toBe('やまなし');
  });
});

describe('limitIntroCardNameInput', () => {
  it('keeps spaces while typing but drops line breaks and cuts at 20 code points', () => {
    expect(limitIntroCardNameInput('やま ')).toBe('やま ');
    expect(limitIntroCardNameInput('a\nb')).toBe('ab');
    expect(Array.from(limitIntroCardNameInput('あ'.repeat(30)))).toHaveLength(20);
  });
});

describe('limitIntroCardNameInput with invisible characters', () => {
  it('drops them while typing', () => {
    expect(limitIntroCardNameInput('やま\u200Eなし')).toBe('やまなし');
  });
});

describe('isValidProfileUrl with invisible characters', () => {
  it('refuses URLs the server would refuse', () => {
    expect(isValidProfileUrl('https://github.com/yamanashi\u200E')).toBe(false);
  });
});

describe('isValidProfileUrl', () => {
  it('accepts https URLs up to 200 characters', () => {
    expect(isValidProfileUrl('https://github.com/yamanashi')).toBe(true);
    expect(isValidProfileUrl(`https://example.com/${'a'.repeat(180)}`)).toBe(true);
    expect(isValidProfileUrl(`https://example.com/${'a'.repeat(181)}`)).toBe(false);
  });

  it('rejects what sync-backend rejects', () => {
    expect(isValidProfileUrl('')).toBe(false);
    expect(isValidProfileUrl('http://github.com/yamanashi')).toBe(false);
    expect(isValidProfileUrl('javascript:alert(1)')).toBe(false);
    expect(isValidProfileUrl('https://user:pass@example.com')).toBe(false);
    expect(isValidProfileUrl('https://example.com/a b')).toBe(false);
    expect(isValidProfileUrl('https://example.com\\@evil.com')).toBe(false);
    expect(isValidProfileUrl('https:///path')).toBe(false);
  });
});

describe('buildInitialIntroCard', () => {
  const events = [
    event('a1', '2026-12-12T13:00:00+09:00', 'a'),
    event('b1', '2026-11-28T13:00:00+09:00', 'b'),
    event('a2', '2026-10-10T13:00:00+09:00', 'a'),
    event('c1', '2026-09-01T13:00:00+09:00', 'c'),
    event('b2', '2025-09-27T13:00:00+09:00', 'b'),
    event('a3', '2025-06-14T13:00:00+09:00', 'a'),
    event('x1', '2026-12-20T13:00:00+09:00', 'x'),
  ];

  it('takes the 5 latest marked events and their groups by count', () => {
    const marked = new Set(['a1', 'b1', 'a2', 'c1', 'b2', 'a3']);
    const card = buildInitialIntroCard(marked, events, NOW);
    expect(card.events).toEqual(['a1', 'b1', 'a2', 'c1', 'b2']);
    // a と b は2件ずつ。同じ件数なら新しい会のコミュニティを先に
    expect(card.groups).toEqual(['a', 'b', 'c']);
    // 5件に入らなかった★も「見た」ことにし、次に開いたとき足さない
    expect(card.seenMarkedUids).toEqual(['a1', 'b1', 'a2', 'c1', 'b2', 'a3']);
  });

  it('skips marked events that have not started, cancelled ones and unmarked ones', () => {
    const marked = new Set(['a1', 'future', 'cancelled']);
    const card = buildInitialIntroCard(marked, [
      ...events,
      event('future', '2027-01-10T13:00:00+09:00', 'a', { open_status: 'open' }),
      event('cancelled', '2026-12-01T13:00:00+09:00', 'a', { open_status: 'cancelled' }),
    ], NOW);
    expect(card.events).toEqual(['a1']);
  });

  it('includes events in progress', () => {
    const card = buildInitialIntroCard(new Set(['now']), [
      event('now', '2026-12-30T11:00:00+09:00', 'a', { open_status: 'open', ended_at: '2026-12-30T14:00:00+09:00' }),
    ], NOW);
    expect(card.events).toEqual(['now']);
  });

  it('starts empty when nothing is marked', () => {
    expect(buildInitialIntroCard(new Set(), events, NOW)).toEqual(EMPTY_INTRO_CARD);
  });
});

describe('dropUnknownCardItems', () => {
  const card = { ...EMPTY_INTRO_CARD, groups: ['a', 'gone'], events: ['e1', 'gone'] };

  it('drops events and communities missing from the list', () => {
    expect(dropUnknownCardItems(card, new Set(['e1']), new Set(['a']))).toMatchObject({ groups: ['a'], events: ['e1'] });
  });

  it('keeps everything of a kind whose list is empty, as the list may have failed to load', () => {
    expect(dropUnknownCardItems(card, new Set(['e1']), new Set())).toMatchObject({ groups: ['a', 'gone'], events: ['e1'] });
  });

  it('returns the same card when everything is known', () => {
    expect(dropUnknownCardItems(card, new Set(['e1', 'gone']), new Set(['a', 'gone']))).toBe(card);
  });
});

describe('applyNewMarkedEvents', () => {
  const events = [
    event('new', '2026-12-26T13:00:00+09:00', 'n'),
    event('e1', '2026-12-12T13:00:00+09:00', 'a'),
    event('e2', '2026-11-28T13:00:00+09:00', 'a'),
    event('e3', '2026-10-10T13:00:00+09:00', 'a'),
    event('e4', '2026-09-01T13:00:00+09:00', 'a'),
    event('e5', '2025-09-27T13:00:00+09:00', 'a'),
    event('removed', '2026-12-01T13:00:00+09:00', 'a'),
  ];
  const saved = {
    ...EMPTY_INTRO_CARD,
    name: 'やまなし',
    groups: ['g1'],
    events: ['e1', 'e2', 'e3', 'e4', 'e5'],
    seenMarkedUids: ['e1', 'e2', 'removed'],
  };

  it('adds a newly marked event and drops the oldest one beyond 5', () => {
    const card = applyNewMarkedEvents(saved, new Set(['e1', 'e2', 'removed', 'new']), events, NOW);
    expect(card.events).toEqual(['new', 'e1', 'e2', 'e3', 'e4']);
    expect(card.groups).toEqual(['g1']);
    expect(card.name).toBe('やまなし');
    expect(card.seenMarkedUids).toEqual(['e1', 'e2', 'removed', 'new']);
  });

  it('does not bring back an event the person removed', () => {
    const card = applyNewMarkedEvents({ ...saved, events: ['e1', 'e2'] }, new Set(['e1', 'e2', 'removed']), events, NOW);
    expect(card.events).toEqual(['e1', 'e2']);
  });

  it('adds without dropping when there is room', () => {
    const card = applyNewMarkedEvents({ ...saved, events: ['e1', 'e2'] }, new Set(['new']), events, NOW);
    expect(card.events).toEqual(['new', 'e1', 'e2']);
  });

  it('waits until a marked future event has started', () => {
    const withFuture = [...events, event('later', '2027-01-10T13:00:00+09:00', 'a', { open_status: 'open' })];
    const before = applyNewMarkedEvents(saved, new Set(['later']), withFuture, NOW);
    expect(before.events).toEqual(saved.events);
    expect(before.seenMarkedUids).not.toContain('later');
    const after = applyNewMarkedEvents(saved, new Set(['later']), withFuture, new Date('2027-01-10T14:00:00+09:00'));
    expect(after.events[0]).toBe('later');
  });

  it('does not let an old event marked later push out newer ones', () => {
    const withOld = [...events, event('old', '2024-01-01T13:00:00+09:00', 'a')];
    const card = applyNewMarkedEvents(saved, new Set(['old']), withOld, NOW);
    expect(card.events).toEqual(saved.events);
    expect(card.seenMarkedUids).toContain('old');
  });

  it('keeps events it cannot find, after the known ones', () => {
    const card = applyNewMarkedEvents({ ...saved, events: ['gone', 'e1'] }, new Set(['new']), events, NOW);
    expect(card.events).toEqual(['new', 'e1', 'gone']);
  });

  it('returns the same object when nothing changes', () => {
    expect(applyNewMarkedEvents(saved, new Set(['e1']), events, NOW)).toBe(saved);
  });
});

describe('toggleLimited', () => {
  it('adds, removes and stops at the limit', () => {
    expect(toggleLimited(['a'], 'b', 2)).toEqual(['a', 'b']);
    expect(toggleLimited(['a', 'b'], 'a', 2)).toEqual(['b']);
    expect(toggleLimited(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
  });
});

describe('sortCardEvents', () => {
  it('returns known events newest first', () => {
    const events = [event('old', '2025-01-01T00:00:00+09:00', 'a'), event('new', '2026-01-01T00:00:00+09:00', 'a')];
    expect(sortCardEvents(['old', 'missing', 'new'], events).map((e) => e.uid)).toEqual(['new', 'old']);
  });
});

describe('formatCardEventDate', () => {
  it('formats in Japan time', () => {
    expect(formatCardEventDate('2026-12-11T23:30:00Z')).toEqual({ date: '2026/12/12', dayOfWeek: '土' });
  });
});

describe('getCardEventDateParts', () => {
  const now = new Date('2026-12-30T21:00:00+09:00');

  it('splits the date in Japan time and leaves out this year', () => {
    expect(getCardEventDateParts('2026-09-11T19:00:00+09:00', now)).toEqual({ year: null, month: '9', day: '11', dayOfWeek: '金' });
    expect(getCardEventDateParts('2027-01-17T10:00:00+09:00', now)).toEqual({ year: '2027', month: '1', day: '17', dayOfWeek: '日' });
    // 日本時間で次の日になる時刻
    expect(getCardEventDateParts('2026-12-31T15:30:00Z', now)).toEqual({ year: '2027', month: '1', day: '1', dayOfWeek: '金' });
  });
});
