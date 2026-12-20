import { describe, it, expect } from 'vitest';
import { getEventArea, getEventLocality, getOutsidePrefecture, countAreas, filterEventsByArea } from './eventAreas';
import { makeEvent } from '../test/fixtures';

describe('getEventArea', () => {
  it('classifies an address in 甲府市 as kofu', () => {
    expect(getEventArea(makeEvent({ address: '山梨県甲府市丸の内1-15-2 第5丸銀ビル3F' }))).toBe('kofu');
  });

  it('classifies an address in 北杜市 as kyohoku-kyosai', () => {
    expect(getEventArea(makeEvent({ address: '山梨県北杜市高根町村山北割３２８８' }))).toBe('kyohoku-kyosai');
  });

  it('classifies an address in 甲斐市 as kofu', () => {
    expect(getEventArea(makeEvent({ address: '山梨県甲斐市竜王新町300' }))).toBe('kofu');
  });

  it('classifies an address in 中央市 as kofu', () => {
    expect(getEventArea(makeEvent({ address: '山梨県中央市山之神1163' }))).toBe('kofu');
  });

  it('classifies an address in 昭和町 as kofu', () => {
    expect(getEventArea(makeEvent({ address: '山梨県中巨摩郡昭和町清水新居2' }))).toBe('kofu');
  });

  it('classifies an address with a 郡 prefix (南都留郡山中湖村) as tobu-fujigoko', () => {
    expect(getEventArea(makeEvent({ address: '山梨県南都留郡山中湖村1234' }))).toBe('tobu-fujigoko');
  });

  it('classifies an address in 身延町 as kyonan', () => {
    expect(getEventArea(makeEvent({ address: '山梨県南巨摩郡身延町430' }))).toBe('kyonan');
  });

  it('classifies a romaji address ending in "<City> Yamanashi" using the city name', () => {
    expect(getEventArea(makeEvent({ address: '2-chōme-35-1 Marunouchi, Kofu Yamanashi' }))).toBe('kofu');
  });

  it('classifies place "オンライン" with empty address as online', () => {
    expect(getEventArea(makeEvent({ address: '', place: 'オンライン' }))).toBe('online');
  });

  it('classifies an address that itself says "オンライン" as online', () => {
    expect(getEventArea(makeEvent({ address: 'オンライン', place: 'オンライン (山梨)' }))).toBe('online');
  });

  it('classifies a null address with no place as other (no signal to estimate a location)', () => {
    expect(getEventArea(makeEvent({ address: null, place: null }))).toBe('other');
  });

  it('classifies an out-of-prefecture address as other', () => {
    expect(getEventArea(makeEvent({ address: '東京都墨田区錦糸４丁目１７−１' }))).toBe('other');
  });

  it('classifies as other when only a place name is given with no address (unresolvable municipality)', () => {
    expect(getEventArea(makeEvent({ address: null, place: '山梨県立図書館イベントスペース東面' }))).toBe('other');
  });
});

describe('getOutsidePrefecture', () => {
  it.each([
    ['〒130-0013 東京都墨田区錦糸４丁目１７−１ 6・4F', '東京都'],
    ['京都府京都市中京区1-1', '京都府'],
    ['北海道札幌市中央区1-1', '北海道'],
    ['日本、〒390-0811 長野県松本市中央1-1', '長野県'],
    ['神奈川県横浜市西区1-1', '神奈川県'],
  ])('県外の住所 %s から %s を読み取る', (address, expected) => {
    expect(getOutsidePrefecture(makeEvent({ address }))).toBe(expected);
  });

  it.each([
    ['山梨県甲府市丸の内1-1-1'],
    ['〒400-0031 山梨県甲府市丸の内1-1-1'],
    ['甲府市丸の内1-1-1 東京都ビル'],
    ['2-chōme-35-1 Marunouchi, Kofu Yamanashi'],
    ['オンライン'],
    [''],
    [null],
  ])('県内や都道府県名のない住所(%s)では null を返す', (address) => {
    expect(getOutsidePrefecture(makeEvent({ address }))).toBeNull();
  });
});

describe('getEventLocality', () => {
  it('県内は市町村名、県外は都道府県名を返す', () => {
    expect(getEventLocality(makeEvent({ address: '山梨県甲府市丸の内1-1-1' }))).toBe('甲府市');
    expect(getEventLocality(makeEvent({ address: '東京都墨田区錦糸4-17-1' }))).toBe('東京都');
  });

  it('県内と同じ名前の町が県外にあっても、都道府県名を返す', () => {
    expect(getEventLocality(makeEvent({ address: '青森県三戸郡南部町1-1' }))).toBe('青森県');
  });
});

describe('countAreas', () => {
  it('counts events per area in fixed geographic order, including zero-count areas', () => {
    const events = [
      makeEvent({ address: '山梨県甲府市' }),
      makeEvent({ address: '山梨県甲府市' }),
      makeEvent({ address: '山梨県北杜市' }),
      makeEvent({ address: '', place: 'オンライン' }),
      makeEvent({ address: '東京都墨田区錦糸４丁目１７−１' }),
    ];

    expect(countAreas(events)).toEqual([
      ['kofu', 2],
      ['kyohoku-kyosai', 1],
      ['kyonan', 0],
      ['tobu-fujigoko', 0],
      ['online', 1],
      ['other', 1],
    ]);
  });
});

describe('filterEventsByArea', () => {
  it('returns all events when area is null', () => {
    const events = [makeEvent({ address: '山梨県甲府市' }), makeEvent({ address: '山梨県北杜市' })];

    expect(filterEventsByArea(events, null)).toEqual(events);
  });

  it('returns only events matching the given area', () => {
    const match = makeEvent({ uid: 'match', address: '山梨県甲府市' });
    const other = makeEvent({ uid: 'other', address: '山梨県北杜市' });

    expect(filterEventsByArea([match, other], 'kofu')).toEqual([match]);
  });

  it('excludes events classified as other when filtering by a different area', () => {
    const event = makeEvent({ address: '東京都墨田区' });

    expect(filterEventsByArea([event], 'kofu')).toEqual([]);
  });

  it('returns events classified as other when filtering by "other"', () => {
    const event = makeEvent({ address: '東京都墨田区' });

    expect(filterEventsByArea([event], 'other')).toEqual([event]);
  });
});
