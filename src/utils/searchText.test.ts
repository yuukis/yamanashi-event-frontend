import { describe, it, expect } from 'vitest';
import { dropUnfinishedRomaji, foldText, matchesSearchTerm, parseSearchQuery, splitByMatches } from './searchText';

const matches = (text: string, query: string, mode?: 'word' | 'anywhere') => (
  parseSearchQuery(query).every((term) => matchesSearchTerm(text, term, mode))
);

describe('foldText', () => {
  it.each([
    ['ＡＷＳ', 'aws'],
    ['Café', 'cafe'],
    ['ﾌﾟﾛｸﾞﾗﾐﾝｸﾞ', 'ぷろぐらみんぐ'],
    ['モクモク', 'もくもく'],
  ])('%s を %s にそろえる', (text, expected) => {
    expect(foldText(text)).toBe(expected);
  });

  it('日本語の濁点は落とさない', () => {
    expect(foldText('ガ')).not.toBe(foldText('カ'));
  });
});

describe('matchesSearchTerm', () => {
  it('英数字の語は、単語の先頭からだけ当てる', () => {
    expect(matches('Go言語の会', 'go')).toBe(true);
    expect(matches('Django Girls', 'go')).toBe(false);
    expect(matches('Django と Go', 'go')).toBe(true);
    expect(matches('甲府Python', 'python')).toBe(true);
  });

  it('anywhere では単語の途中でも当てる', () => {
    expect(matches('JAWS-UG山梨', 'AWS')).toBe(false);
    expect(matches('JAWS-UG山梨', 'AWS', 'anywhere')).toBe(true);
  });

  it('記号で始まる語は、途中でも当てる', () => {
    expect(matches('shingen.py', '.py')).toBe(true);
  });

  it('英語の表記とカタカナの読みの、どちらでも当てる', () => {
    expect(matches('WordPress Meetup', 'ワードプレス')).toBe(true);
    expect(matches('ワードプレスの会', 'wordpress')).toBe(true);
    expect(matches('コーダー道場甲府', 'CoderDojo')).toBe(true);
    expect(matches('CoderDojo韮崎', 'コーダー道場')).toBe(true);
  });

  it('文字がなければ当てない', () => {
    expect(matchesSearchTerm(null, ['aws'])).toBe(false);
  });
});

describe('parseSearchQuery', () => {
  it('全角の空白でも区切り、同じ語はまとめる', () => {
    expect(parseSearchQuery('　AWS　甲府 aws ')).toEqual([['aws'], ['甲府']]);
    expect(parseSearchQuery('  ')).toEqual([]);
  });

  it('空白を含むつづりを1語として扱い、読みの違いにも当てる', () => {
    expect(matches('ラズパイ勉強会', 'Raspberry　Pi')).toBe(true);
    expect(matches('甲府でラズパイ勉強会', 'raspberry pi 甲府')).toBe(true);
    expect(matches('ラズパイ勉強会', 'raspberry pi 甲府')).toBe(false);
    expect(parseSearchQuery('raspberry pico')).toEqual([['raspberry'], ['pico']]);
  });
});

describe('dropUnfinishedRomaji', () => {
  it.each([
    ['もくｍ', 'もく'],
    ['もくm', 'もく'],
    ['ｋ', ''],
    ['aws ｋ', 'aws '],
    ['もくもく', 'もくもく'],
    ['aws', 'aws'],
  ])('%s は %s として探す', (text, expected) => {
    expect(dropUnfinishedRomaji(text)).toBe(expected);
  });
});

describe('splitByMatches', () => {
  it('元の文字のまま、当たった部分を分ける', () => {
    expect(splitByMatches('山梨ＡＷＳの会', parseSearchQuery('aws'))).toEqual([
      { text: '山梨', isMatch: false },
      { text: 'ＡＷＳ', isMatch: true },
      { text: 'の会', isMatch: false },
    ]);
  });

  it('文字をそろえると長さが変わる文字があっても、位置がずれない', () => {
    expect(splitByMatches('㈱ﾌﾟﾛの会', parseSearchQuery('プロ'))).toEqual([
      { text: '㈱', isMatch: false },
      { text: 'ﾌﾟﾛ', isMatch: true },
      { text: 'の会', isMatch: false },
    ]);
  });

  it('当たらなければ1つのまま返す', () => {
    expect(splitByMatches('Django', parseSearchQuery('go'))).toEqual([{ text: 'Django', isMatch: false }]);
  });
});
