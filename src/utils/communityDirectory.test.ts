import { describe, it, expect } from 'vitest';
import { makeEvent, makeGroup } from '../test/fixtures';
import {
  buildCommonKeywords,
  buildCommunityShelves,
  buildEventPageShelf,
  buildOtherCommunities,
  buildThemes,
  matchesCommunityQuery,
  mergeEvents,
  type CommunityShelf,
} from './communityDirectory';

const NOW = new Date('2026-12-18T12:00:00+09:00');

function event(uid: string, groupKey: string, startedAt: string, keywords: string[] = []) {
  return makeEvent({ uid, group_key: groupKey, started_at: startedAt, keywords });
}

describe('mergeEvents', () => {
  it('drops duplicates that appear in several sources', () => {
    const a = event('e1', 'g', '2026-11-01T10:00:00+09:00');
    const b = event('e2', 'g', '2026-12-20T10:00:00+09:00');
    expect(mergeEvents([a, b], [b]).map((e) => e.uid)).toEqual(['e1', 'e2']);
  });
});

describe('buildCommunityShelves', () => {
  const alpha = makeGroup({ key: 'alpha', title: 'Alpha' });
  const beta = makeGroup({ key: 'beta', title: 'Beta' });
  const gamma = makeGroup({ key: 'gamma', title: 'Gamma' });

  it('keeps only communities with events in the last 12 months', () => {
    const shelves = buildCommunityShelves([alpha, beta], [
      event('a1', 'alpha', '2026-03-01T10:00:00+09:00'),
      event('b1', 'beta', '2025-11-30T10:00:00+09:00'),
    ], NOW);

    expect(shelves.map((shelf) => shelf.group.key)).toEqual(['alpha']);
  });

  it('puts the next event first and then past events from newest, up to three', () => {
    const [shelf] = buildCommunityShelves([alpha], [
      event('past-old', 'alpha', '2026-02-01T10:00:00+09:00'),
      event('past-new', 'alpha', '2026-11-01T10:00:00+09:00'),
      event('past-mid', 'alpha', '2026-06-01T10:00:00+09:00'),
      event('next', 'alpha', '2026-12-20T10:00:00+09:00'),
      event('later', 'alpha', '2027-01-20T10:00:00+09:00'),
    ], NOW);

    expect(shelf.shelfEvents.map((e) => e.uid)).toEqual(['next', 'past-new', 'past-mid']);
    expect(shelf.nextEvent?.uid).toBe('next');
    expect(shelf.lastEvent?.uid).toBe('past-new');
    expect(shelf.recentEventCount).toBe(3);
  });

  it('counts held and upcoming events per month, for the last 12 months and the next 3', () => {
    const [shelf] = buildCommunityShelves([alpha], [
      event('jan', 'alpha', '2026-01-15T10:00:00+09:00'),
      event('jan2', 'alpha', '2026-01-25T10:00:00+09:00'),
      event('dec', 'alpha', '2026-12-05T10:00:00+09:00'),
      event('dec-upcoming', 'alpha', '2026-12-27T10:00:00+09:00'),
      event('feb-upcoming', 'alpha', '2027-02-14T10:00:00+09:00'),
      event('too-far', 'alpha', '2027-06-01T10:00:00+09:00'),
    ], NOW);

    expect(shelf.activityMonths).toHaveLength(15);
    expect(shelf.activityMonths[0]).toEqual({ year: 2026, month: 1, count: 2, upcomingCount: 0, isFuture: false });
    expect(shelf.activityMonths[11]).toEqual({ year: 2026, month: 12, count: 1, upcomingCount: 1, isFuture: false });
    expect(shelf.activityMonths[13]).toEqual({ year: 2027, month: 2, count: 0, upcomingCount: 1, isFuture: true });
    expect(shelf.activityMonths.map((month) => month.upcomingCount).reduce((a, b) => a + b)).toBe(2);
    expect(shelf.recentEventCount).toBe(3);
    expect(shelf.isMonthly).toBe(false);
  });

  it('marks communities active in at least ten of the months as monthly', () => {
    const events = Array.from({ length: 10 }, (_, index) => (
      event(`m${index}`, 'alpha', `2026-${String(index + 1).padStart(2, '0')}-10T10:00:00+09:00`)
    ));
    const [shelf] = buildCommunityShelves([alpha], events, NOW);

    expect(shelf.isMonthly).toBe(true);
  });

  it('orders by the nearest next event, then by the most recent past event', () => {
    const shelves = buildCommunityShelves([alpha, beta, gamma], [
      event('a-past', 'alpha', '2026-12-01T10:00:00+09:00'),
      event('b-next', 'beta', '2027-01-10T10:00:00+09:00'),
      event('g-next', 'gamma', '2026-12-20T10:00:00+09:00'),
    ], NOW);

    expect(shelves.map((shelf) => shelf.group.key)).toEqual(['gamma', 'beta', 'alpha']);
  });
});

describe('buildThemes', () => {
  function shelf(key: string, keywords: string[]): CommunityShelf {
    return { group: makeGroup({ key }), keywords: new Set(keywords) } as CommunityShelf;
  }

  it('returns keywords shared by several but not most communities, most common first', () => {
    const themes = buildThemes([
      shelf('a', ['初心者歓迎', 'AI', 'LT会']),
      shelf('b', ['初心者歓迎', 'AI', 'LT会']),
      shelf('c', ['初心者歓迎', 'AI']),
      shelf('d', ['初心者歓迎', 'Python']),
    ]);

    // 「初心者歓迎」は全コミュニティに付くので除き、1つにしか付かない「Python」も除く。
    expect(themes).toEqual(['AI', 'LT会']);
  });
});

describe('buildCommonKeywords', () => {
  function shelf(key: string, keywords: string[]): CommunityShelf {
    return { group: makeGroup({ key }), keywords: new Set(keywords) } as CommunityShelf;
  }

  it('returns the keywords that themes leave out for being on most communities', () => {
    const shelves = [
      shelf('a', ['初心者歓迎', 'AI', 'LT会']),
      shelf('b', ['初心者歓迎', 'AI', 'LT会']),
      shelf('c', ['初心者歓迎', 'AI']),
      shelf('d', ['初心者歓迎', 'Python']),
    ];

    // 4つのうち3つまでならテーマにできる(75%)。4つ全部に付く語だけが当たる
    expect([...buildCommonKeywords(shelves)]).toEqual(['初心者歓迎']);
  });

  it('returns nothing for a single community', () => {
    expect(buildCommonKeywords([shelf('a', ['AI'])]).size).toBe(0);
  });
});

describe('buildOtherCommunities', () => {
  it('lists the communities without recent events by name', () => {
    const groups = [
      makeGroup({ key: 'active', title: 'Active' }),
      makeGroup({ key: 'yamanashi', title: '山梨Web勉強会' }),
      makeGroup({ key: 'kofurb', title: 'Kofu.rb' }),
    ];

    expect(buildOtherCommunities(groups, new Set(['active'])).map((group) => group.key)).toEqual(['kofurb', 'yamanashi']);
  });
});

describe('matchesCommunityQuery', () => {
  it('matches the title or description, ignoring case and surrounding spaces', () => {
    const group = makeGroup({ title: 'Kofu.rb', sub_title: '甲府のRubyコミュニティ' });
    expect(matchesCommunityQuery(group, ' ruby ')).toBe(true);
    expect(matchesCommunityQuery(group, 'kofu')).toBe(true);
    expect(matchesCommunityQuery(group, 'Python')).toBe(false);
    expect(matchesCommunityQuery(group, '')).toBe(true);
  });
});

describe('buildEventPageShelf', () => {
  const alpha = makeGroup({ key: 'alpha', title: 'Alpha' });

  it('lists events older than 12 months too, from the last held, without the current event', () => {
    const shelf = buildEventPageShelf(alpha, [
      event('old', 'alpha', '2023-05-01T10:00:00+09:00'),
      event('current', 'alpha', '2026-11-01T10:00:00+09:00'),
      event('older', 'alpha', '2024-05-01T10:00:00+09:00'),
      event('next', 'alpha', '2026-12-20T10:00:00+09:00'),
    ], NOW, 'current');

    expect(shelf.shelfEvents.map((e) => e.uid)).toEqual(['next', 'older', 'old']);
    // 草と回数には表示中のイベントも数える
    expect(shelf.recentEventCount).toBe(1);
    expect(shelf.lastEvent?.uid).toBe('current');
  });

  it('keeps the next event as next even when it is the current one, but does not shelve it', () => {
    const shelf = buildEventPageShelf(alpha, [
      event('current', 'alpha', '2026-12-20T10:00:00+09:00'),
      event('later', 'alpha', '2027-01-20T10:00:00+09:00'),
      event('past', 'alpha', '2026-10-01T10:00:00+09:00'),
    ], NOW, 'current');

    expect(shelf.nextEvent?.uid).toBe('current');
    expect(shelf.shelfEvents.map((e) => e.uid)).toEqual(['later', 'past']);
  });

  it('has no activity when nothing happened in the window', () => {
    const shelf = buildEventPageShelf(alpha, [event('old', 'alpha', '2023-05-01T10:00:00+09:00')], NOW, 'x');

    expect(shelf.recentEventCount).toBe(0);
    expect(shelf.activityMonths.every((month) => month.count === 0 && month.upcomingCount === 0)).toBe(true);
  });
});
