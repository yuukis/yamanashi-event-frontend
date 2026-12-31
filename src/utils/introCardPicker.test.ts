import { describe, it, expect } from 'vitest';
import { filterPickerEvents, getPickableEvents, getPickerGroupKeys, getPickerYears, rankPickerGroups } from './introCardPicker';
import { parseSearchQuery } from './searchText';
import type { ApiEvent, ApiGroup } from '../types/events';

function event(uid: string, startedAt: string, groupKey: string, extra: Partial<ApiEvent> = {}): ApiEvent {
  return {
    uid,
    title: `${uid} の会`,
    event_url: 'https://example.com',
    started_at: startedAt,
    ended_at: startedAt,
    updated_at: startedAt,
    open_status: 'close',
    group_key: groupKey,
    group_name: `${groupKey}勉強会`,
    ...extra,
  };
}

const NOW = new Date('2026-12-30T12:00:00+09:00');
const EVENTS = [
  event('a1', '2026-12-12T13:00:00+09:00', 'a'),
  event('b1', '2026-01-01T00:30:00+09:00', 'b'),
  event('a2', '2025-12-31T23:30:00+09:00', 'a'),
  event('c1', '2025-06-01T13:00:00+09:00', 'c'),
  event('future', '2027-01-10T13:00:00+09:00', 'a', { open_status: 'open' }),
  event('cancelled', '2026-11-01T13:00:00+09:00', 'b', { open_status: 'cancelled' }),
];
const MARKED = new Set(['a1', 'a2', 'b1']);

describe('getPickableEvents', () => {
  it('keeps started, not cancelled events, newest first', () => {
    expect(getPickableEvents(EVENTS, NOW).map((e) => e.uid)).toEqual(['a1', 'b1', 'a2', 'c1']);
  });
});

describe('filterPickerEvents', () => {
  const pickable = getPickableEvents(EVENTS, NOW);
  const none = { isMarkedOnly: false, year: null, groupKey: null, terms: [] };

  it('combines the star, year and community pills', () => {
    expect(filterPickerEvents(pickable, { ...none, isMarkedOnly: true }, MARKED).map((e) => e.uid)).toEqual(['a1', 'b1', 'a2']);
    expect(filterPickerEvents(pickable, { ...none, isMarkedOnly: true, year: 2026 }, MARKED).map((e) => e.uid)).toEqual(['a1', 'b1']);
    expect(filterPickerEvents(pickable, { ...none, isMarkedOnly: true, year: 2026, groupKey: 'a' }, MARKED).map((e) => e.uid)).toEqual(['a1']);
  });

  it('decides the year in Japan time', () => {
    expect(filterPickerEvents(pickable, { ...none, year: 2025 }, MARKED).map((e) => e.uid)).toEqual(['a2', 'c1']);
  });

  it('searches titles and community names', () => {
    expect(filterPickerEvents(pickable, { ...none, terms: parseSearchQuery('c勉強会') }, MARKED).map((e) => e.uid)).toEqual(['c1']);
  });
});

describe('getPickerYears', () => {
  it('lists years with events, newest first', () => {
    expect(getPickerYears(getPickableEvents(EVENTS, NOW))).toEqual([2026, 2025]);
  });
});

describe('getPickerGroupKeys', () => {
  it('puts the card communities first, then communities with marked events by count', () => {
    expect(getPickerGroupKeys(EVENTS, MARKED, ['c'])).toEqual(['c', 'a', 'b']);
    expect(getPickerGroupKeys(EVENTS, MARKED, ['b'])).toEqual(['b', 'a']);
  });
});

describe('rankPickerGroups', () => {
  const groups: ApiGroup[] = [
    { key: 'c', title: 'c勉強会' },
    { key: 'd', title: 'd勉強会' },
    { key: 'b', title: 'b勉強会' },
    { key: 'a', title: 'a勉強会' },
  ];
  const pickable = getPickableEvents(EVENTS, NOW);

  it('lists every community: marked counts first, then the most recent', () => {
    expect(rankPickerGroups(groups, pickable, MARKED, []).map((g) => [g.group.key, g.markedCount])).toEqual([
      ['a', 2], ['b', 1], ['c', 0], ['d', 0],
    ]);
  });

  it('filters by search', () => {
    expect(rankPickerGroups(groups, pickable, MARKED, parseSearchQuery('d勉強会')).map((g) => g.group.key)).toEqual(['d']);
  });
});
