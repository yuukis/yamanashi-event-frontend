import { describe, it, expect } from 'vitest';
import {
  buildSlides,
  buildSlidesPath,
  formatSlideTimeRange,
  getCountdown,
  getSlideDateParts,
  getSlideImageCandidates,
  getSlideKeywords,
  getSlideVenue,
  getTitleSize,
  LIST_PAGE_SIZE,
  splitHeadingPhrases,
  parseSlideTheme,
  parseSlidesOptions,
  selectSlideEvents,
} from './slides';
import type { ApiEvent, EventWithGroup } from '../types/events';

function makeEvent(overrides: Partial<EventWithGroup> = {}): EventWithGroup {
  return {
    uid: 'event-1',
    title: 'テストイベント',
    event_url: 'https://example.connpass.com/event/1/',
    started_at: '2026-12-27T13:30:00+09:00',
    ended_at: '2026-12-27T17:00:00+09:00',
    updated_at: '2026-12-01T00:00:00+09:00',
    open_status: 'open',
    address: '山梨県甲府市丸の内1-1-1',
    ...overrides,
  };
}

const NOW = new Date('2026-12-21T10:00:00+09:00');
const ALL = { days: 60, group: null, keyword: null, area: null };

describe('parseSlidesOptions', () => {
  it('uses the defaults when no parameter is given', () => {
    expect(parseSlidesOptions(new URLSearchParams())).toEqual({
      intervalSeconds: 10,
      limit: null,
      days: 60,
      group: null,
      keyword: null,
      area: null,
    });
  });

  it('clamps numbers into their ranges and ignores values that are not numbers', () => {
    const options = parseSlidesOptions(new URLSearchParams('interval=1&days=abc'));
    expect(options.intervalSeconds).toBe(5);
    expect(options.days).toBe(60);
  });

  it('limits the event slides only when a positive number is given', () => {
    const limitOf = (query: string) => parseSlidesOptions(new URLSearchParams(query)).limit;
    expect(limitOf('limit=3')).toBe(3);
    expect(limitOf('limit=30')).toBe(30);
    expect(limitOf('limit=0')).toBeNull();
    expect(limitOf('limit=abc')).toBeNull();
  });

  it('applies only one filter, in the order group > keyword > area', () => {
    expect(parseSlidesOptions(new URLSearchParams('group=techmujin&keyword=python&area=kofu')))
      .toMatchObject({ group: 'techmujin', keyword: null, area: null });
    expect(parseSlidesOptions(new URLSearchParams('keyword=python&area=kofu')))
      .toMatchObject({ group: null, keyword: 'python', area: null });
    expect(parseSlidesOptions(new URLSearchParams('area=kofu')))
      .toMatchObject({ group: null, keyword: null, area: 'kofu' });
  });

  it('ignores an unknown area', () => {
    expect(parseSlidesOptions(new URLSearchParams('area=tokyo')).area).toBeNull();
  });
});

describe('selectSlideEvents', () => {
  it('keeps only events that have not started yet, nearest first', () => {
    const later = makeEvent({ uid: 'later', started_at: '2027-01-16T13:00:00+09:00', ended_at: '2027-01-16T17:00:00+09:00' });
    const sooner = makeEvent({ uid: 'sooner' });
    const ongoing = makeEvent({ uid: 'ongoing', started_at: '2026-12-21T09:00:00+09:00', ended_at: '2026-12-21T12:00:00+09:00' });
    const ended = makeEvent({ uid: 'ended', started_at: '2026-12-20T09:00:00+09:00', ended_at: '2026-12-20T12:00:00+09:00' });

    expect(selectSlideEvents([later, ongoing, ended, sooner], NOW, ALL).map((e) => e.uid)).toEqual(['sooner', 'later']);
  });

  it('drops cancelled and closed events', () => {
    const cancelled = makeEvent({ uid: 'cancelled', open_status: 'cancelled' });
    const closed = makeEvent({ uid: 'closed', open_status: 'close' });
    expect(selectSlideEvents([cancelled, closed], NOW, ALL)).toEqual([]);
  });

  it('keeps only events within the given number of days', () => {
    const inside = makeEvent({ uid: 'inside', started_at: '2026-12-28T10:00:00+09:00' });
    const outside = makeEvent({ uid: 'outside', started_at: '2026-12-28T10:00:01+09:00' });
    expect(selectSlideEvents([inside, outside], NOW, { ...ALL, days: 7 }).map((e) => e.uid)).toEqual(['inside']);
  });

  it('filters by group, keyword and area', () => {
    const events = [
      makeEvent({ uid: 'a', group_key: 'techmujin', keywords: ['python'] }),
      makeEvent({ uid: 'b', group_key: 'kainokuni', address: '山梨県北杜市高根町1' }),
    ];
    expect(selectSlideEvents(events, NOW, { ...ALL, group: 'kainokuni' }).map((e) => e.uid)).toEqual(['b']);
    expect(selectSlideEvents(events, NOW, { ...ALL, keyword: 'python' }).map((e) => e.uid)).toEqual(['a']);
    expect(selectSlideEvents(events, NOW, { ...ALL, area: 'kyohoku-kyosai' }).map((e) => e.uid)).toEqual(['b']);
  });
});

describe('buildSlides', () => {
  function events(count: number): ApiEvent[] {
    return Array.from({ length: count }, (_, i) => makeEvent({ uid: `e${i + 1}` }));
  }

  it('puts the list first, then one slide per event, then the closing slide', () => {
    const slides = buildSlides(events(3), null);
    expect(slides.map((s) => s.key)).toEqual(['list-1', 'event-e1', 'event-e2', 'event-e3', 'closing']);
    expect(slides[1]).toMatchObject({ kind: 'event', position: 1, total: 3 });
  });

  it(`splits the list into pages of ${LIST_PAGE_SIZE}`, () => {
    const slides = buildSlides(events(11), 1);
    const lists = slides.filter((s) => s.kind === 'list');
    expect(lists.map((s) => s.events.length)).toEqual([5, 5, 1]);
    expect(lists.map((s) => `${s.page}/${s.pageCount}`)).toEqual(['1/3', '2/3', '3/3']);
    expect(lists.every((s) => s.totalCount === 11)).toBe(true);
  });

  it('gives every event its own slide when there is no limit', () => {
    const slides = buildSlides(events(25), null);
    expect(slides.filter((s) => s.kind === 'event')).toHaveLength(25);
  });

  it('makes slides only for the nearest events up to the limit, while the list shows all', () => {
    const slides = buildSlides(events(8), 2);
    expect(slides.filter((s) => s.kind === 'event').map((s) => s.key)).toEqual(['event-e1', 'event-e2']);
    expect(slides.filter((s) => s.kind === 'list').flatMap((s) => s.events)).toHaveLength(8);
  });

  it('still shows an empty list and the closing slide when there is no event', () => {
    const slides = buildSlides([], null);
    expect(slides).toEqual([
      { kind: 'list', key: 'list-1', events: [], page: 1, pageCount: 1, totalCount: 0 },
      { kind: 'closing', key: 'closing' },
    ]);
  });
});

describe('dates in Japan time', () => {
  it('formats the date, weekday and time in Japan time', () => {
    expect(getSlideDateParts('2026-12-27T04:30:00Z')).toEqual({ month: 12, day: 27, weekday: '日', time: '13:30' });
  });

  it('formats the time range, adding the end date only when the event spans days', () => {
    expect(formatSlideTimeRange('2026-12-27T13:30:00+09:00', '2026-12-27T17:00:00+09:00')).toBe('13:30 – 17:00');
    expect(formatSlideTimeRange('2026-12-27T13:30:00+09:00', '2026-12-28T10:00:00+09:00')).toBe('13:30 – 12月28日 10:00');
  });

  it('counts days by calendar day in Japan time', () => {
    const lateNight = new Date('2026-12-21T23:59:00+09:00');
    expect(getCountdown('2026-12-22T00:30:00+09:00', lateNight)).toEqual({ daysUntil: 1, label: '明日', isSoon: true });
    expect(getCountdown('2026-12-21T23:59:30+09:00', lateNight).label).toBe('今日');
    expect(getCountdown('2026-12-28T10:00:00+09:00', NOW)).toEqual({ daysUntil: 7, label: 'あと7日', isSoon: true });
    expect(getCountdown('2026-12-29T10:00:00+09:00', NOW)).toEqual({ daysUntil: 8, label: 'あと8日', isSoon: false });
  });
});

describe('getTitleSize', () => {
  it('makes titles over 30 characters smaller, and those over 60 smaller still', () => {
    expect(getTitleSize('あ'.repeat(30))).toBe('normal');
    expect(getTitleSize('あ'.repeat(31))).toBe('long');
    expect(getTitleSize('あ'.repeat(60))).toBe('long');
    expect(getTitleSize('あ'.repeat(61))).toBe('very-long');
  });

  it('counts characters, not UTF-16 code units', () => {
    expect(getTitleSize('🎉'.repeat(30))).toBe('normal');
  });
});

describe('getSlideImageCandidates', () => {
  it('tries the event image first, then the community logo', () => {
    expect(getSlideImageCandidates(makeEvent({ image_url: 'https://a/event.png', group_image_url: 'https://a/logo.png' })))
      .toEqual(['https://a/event.png', 'https://a/logo.png']);
  });

  it('skips missing images and duplicates', () => {
    expect(getSlideImageCandidates(makeEvent({ image_url: null, group_image_url: 'https://a/logo.png' }))).toEqual(['https://a/logo.png']);
    expect(getSlideImageCandidates(makeEvent({ image_url: 'https://a/x.png', group_image_url: 'https://a/x.png' }))).toEqual(['https://a/x.png']);
    expect(getSlideImageCandidates(makeEvent({ image_url: '', group_image_url: undefined }))).toEqual([]);
  });
});

describe('getSlideVenue', () => {
  it('puts the municipality before the venue name', () => {
    expect(getSlideVenue(makeEvent({ place: '山梨県立図書館', address: '山梨県甲府市北口２丁目８−１' })))
      .toEqual({ locality: '甲府市', name: '山梨県立図書館' });
  });

  it('does not repeat the municipality when the venue name already has it', () => {
    expect(getSlideVenue(makeEvent({ place: '甲府市役所', address: '山梨県甲府市丸の内1-18-1' })))
      .toEqual({ locality: null, name: '甲府市役所' });
  });

  it('uses the address alone when there is no venue name', () => {
    expect(getSlideVenue(makeEvent({ place: null, address: '山梨県北杜市高根町1' })))
      .toEqual({ locality: null, name: '山梨県北杜市高根町1' });
  });

  it('shows the prefecture for an event outside Yamanashi', () => {
    expect(getSlideVenue(makeEvent({ place: '長野市生涯学習センター', address: '長野県長野市南千歳1-22-6' })))
      .toEqual({ locality: '長野県', name: '長野市生涯学習センター' });
  });

  it('shows online events without a municipality', () => {
    expect(getSlideVenue(makeEvent({ place: 'Zoom', address: 'オンライン' }))).toEqual({ locality: null, name: 'Zoom' });
    expect(getSlideVenue(makeEvent({ place: null, address: 'オンライン' }))).toEqual({ locality: null, name: 'オンライン' });
  });

  it('returns nothing when neither venue nor address is known', () => {
    expect(getSlideVenue(makeEvent({ place: null, address: null }))).toBeNull();
  });
});

describe('splitHeadingPhrases', () => {
  it('splits at spaces, keeping each run together', () => {
    expect(splitHeadingPhrases('テック無尽 ふりかえり＆忘年会2026')).toEqual(['テック無尽', ' ', 'ふりかえり＆忘年会2026']);
  });

  it('splits after Japanese punctuation as well', () => {
    expect(splitHeadingPhrases('[Shingen.py] 山梨はもう測ってある。山梨全域の点群データやオープンデータでMVPを作ろう'))
      .toEqual(['[Shingen.py]', ' ', '山梨はもう測ってある。', '山梨全域の点群データやオープンデータでMVPを作ろう']);
    expect(splitHeadingPhrases('来てね！待ってます')).toEqual(['来てね！', '待ってます']);
  });

  it('treats full-width and repeated spaces as one break and ignores spaces at the ends', () => {
    expect(splitHeadingPhrases('  山梨　 もくもく会 ')).toEqual(['山梨', ' ', 'もくもく会']);
  });

  it('keeps a title with no break point as one run', () => {
    expect(splitHeadingPhrases('子ども向けプログラミングクラブ')).toEqual(['子ども向けプログラミングクラブ']);
  });
});

describe('parseSlideTheme', () => {
  it('is dark unless light is asked for', () => {
    expect(parseSlideTheme(new URLSearchParams())).toBe('dark');
    expect(parseSlideTheme(new URLSearchParams('theme=light'))).toBe('light');
    expect(parseSlideTheme(new URLSearchParams('theme=blue'))).toBe('dark');
  });
});

describe('buildSlidesPath', () => {
  it('opens the slides with no filter', () => {
    expect(buildSlidesPath({ group: null, keyword: null, area: null })).toBe('/slides');
  });

  it('passes on only the filter that takes effect, in the same order as the top page', () => {
    expect(buildSlidesPath({ group: 'techmujin', keyword: 'Python', area: 'kofu' })).toBe('/slides?group=techmujin');
    expect(buildSlidesPath({ group: null, keyword: 'C++', area: 'kofu' })).toBe('/slides?keyword=C%2B%2B');
    expect(buildSlidesPath({ group: null, keyword: null, area: 'kofu' })).toBe('/slides?area=kofu');
  });
});

describe('getSlideKeywords', () => {
  it('shows up to the first three keywords, skipping blank ones', () => {
    expect(getSlideKeywords({ keywords: ['AI', ' ', 'Python', 'もくもく会', 'ハッカソン'] })).toEqual(['AI', 'Python', 'もくもく会']);
  });

  it('shows nothing when there are no keywords', () => {
    expect(getSlideKeywords({ keywords: null })).toEqual([]);
    expect(getSlideKeywords({})).toEqual([]);
  });
});
