import { describe, it, expect } from 'vitest';
import { attachGroupDates, buildSearchPath, getEventMatchReason, getGroupMatchedKeywords, putNameMatchesFirst, searchEvents, searchGroups } from './siteSearch';
import { parseSearchQuery } from './searchText';
import { makeEvent, makeGroup } from '../test/fixtures';

const uids = (events: { uid: string }[]) => events.map((event) => event.uid);

describe('searchEvents', () => {
  const events = [
    makeEvent({ uid: 'title', title: 'AWS 入門' }),
    makeEvent({ uid: 'keyword', title: 'LT大会', keywords: ['AWS'], address: '山梨県甲府市' }),
    makeEvent({ uid: 'group', title: '勉強会', group_name: 'JAWS-UG山梨' }),
    makeEvent({ uid: 'other', title: 'Ruby の会' }),
  ];

  it('題名・キーワード・コミュニティ名から探す', () => {
    expect(uids(searchEvents(events, parseSearchQuery('aws')))).toEqual(['title', 'keyword', 'group']);
  });

  it('語が2つ以上なら、別々の項目でもすべてに当たるものだけにする', () => {
    expect(uids(searchEvents(events, parseSearchQuery('AWS 甲府')))).toEqual(['keyword']);
  });

  it('ハッシュタグは「#」を付けても付けなくても当て、「#10」は題名にも当てる', () => {
    const tagged = [makeEvent({ uid: 'tag', hash_tag: 'jawsug' }), makeEvent({ uid: 'number', title: 'もくもく会 #10' })];
    for (const query of ['jawsug', '#jawsug', '＃JAWSUG']) {
      expect(uids(searchEvents(tagged, parseSearchQuery(query)))).toEqual(['tag']);
    }
    expect(uids(searchEvents(tagged, parseSearchQuery('#10')))).toEqual(['number']);
    const several = [makeEvent({ uid: 'several', hash_tag: 'CoderDojo  #甲府　Pepper' })];
    expect(uids(searchEvents(several, parseSearchQuery('#coderdojo #甲府 #pepper')))).toEqual(['several']);
  });

  it('ローマ字の住所のイベントも、日本語の地名で当てる', () => {
    const romaji = [makeEvent({ uid: 'romaji', address: '1610 Kamiimasuwa, Minami-Alps Yamanashi' })];
    expect(uids(searchEvents(romaji, parseSearchQuery('南アルプス')))).toEqual(['romaji']);
    expect(searchEvents(romaji, parseSearchQuery('甲府'))).toEqual([]);
  });

  it('何も入力していなければ何も返さない', () => {
    expect(searchEvents(events, [])).toEqual([]);
  });
});

describe('searchGroups', () => {
  const groups = [
    makeGroup({ key: 'jaws', title: 'JAWS-UG山梨' }),
    makeGroup({ key: 'shingen', title: 'shingen.py', sub_title: '山梨のPythonコミュニティ' }),
  ];

  it('名前は途中でも、紹介文は単語の先頭から当てる', () => {
    expect(searchGroups(groups, parseSearchQuery('AWS')).map((group) => group.key)).toEqual(['jaws']);
    expect(searchGroups(groups, parseSearchQuery('.py')).map((group) => group.key)).toEqual(['shingen']);
    expect(searchGroups(groups, parseSearchQuery('python')).map((group) => group.key)).toEqual(['shingen']);
    expect(searchGroups(groups, parseSearchQuery('thon'))).toEqual([]);
  });

  it('コミュニティ自身のキーワードでも当て、名前で分からないときだけキーワードを示す', () => {
    const kofurb = makeGroup({ key: 'kofurb', title: 'Kofu.rb', keywords: ['Ruby', 'LT会'] });
    const none = makeGroup({ key: 'none', title: '山梨SPA', keywords: null });
    const ruby = parseSearchQuery('ルビー');
    expect(searchGroups([kofurb, none], ruby)).toEqual([kofurb]);
    expect(getGroupMatchedKeywords(kofurb, ruby)).toEqual(['Ruby']);
    expect(getGroupMatchedKeywords(kofurb, parseSearchQuery('kofu'))).toEqual([]);
    expect(getGroupMatchedKeywords(none, ruby)).toEqual([]);
  });
});

describe('getEventMatchReason', () => {
  const terms = parseSearchQuery('aws');

  it('題名に当たっていれば、何も添えない', () => {
    expect(getEventMatchReason(makeEvent({ title: 'AWS', keywords: ['AWS'] }), terms))
      .toEqual({ keywords: [], isCatch: false, isGroupName: false });
  });

  it('題名に当たっていなければ、当たったキーワード・コミュニティ名・キャッチを示す', () => {
    expect(getEventMatchReason(makeEvent({ keywords: ['AWS', 'LT'] }), terms).keywords).toEqual(['AWS']);
    expect(getEventMatchReason(makeEvent({ group_name: 'JAWS-UG山梨' }), terms).isGroupName).toBe(true);
    expect(getEventMatchReason(makeEvent({ catch: 'AWS を学ぶ' }), terms).isCatch).toBe(true);
  });
});

describe('putNameMatchesFirst', () => {
  it('すべての語が名前に入っているものを先にし、それぞれの中の順は変えない', () => {
    const items = ['もくもく会', 'AI BASE', 'JAWS-UG山梨', '東京-山梨 AI ミートアップ']
      .map((title) => ({ group: makeGroup({ key: title, title, keywords: ['AI'] }), nextEvent: null, lastEvent: null }));
    const titles = (query: string) => putNameMatchesFirst(items, parseSearchQuery(query)).map(({ group }) => group.title);
    expect(titles('AI')).toEqual(['AI BASE', '東京-山梨 AI ミートアップ', 'もくもく会', 'JAWS-UG山梨']);
    expect(titles('AI 山梨')).toEqual(['東京-山梨 AI ミートアップ', 'もくもく会', 'AI BASE', 'JAWS-UG山梨']);
  });
});

describe('attachGroupDates', () => {
  it('次の予定が近い順、そのあとに最近開催した順で並べる', () => {
    const groups = ['none', 'old', 'recent', 'later', 'soon'].map((key) => makeGroup({ key }));
    const at = (group_key: string, date: string) => makeEvent({ uid: `${group_key}-${date}`, group_key, started_at: `${date}T10:00:00+09:00` });
    const result = attachGroupDates(
      groups,
      [at('soon', '2026-03-01'), at('soon', '2026-02-01'), at('later', '2026-02-10')],
      [at('old', '2020-01-01'), at('recent', '2025-01-01'), at('recent', '2024-01-01')],
    );
    expect(result.map(({ group }) => group.key)).toEqual(['soon', 'later', 'recent', 'old', 'none']);
    expect(result[0].nextEvent?.uid).toBe('soon-2026-02-01');
    expect(result[2].lastEvent?.uid).toBe('recent-2025-01-01');
  });
});

it('buildSearchPath は言葉をエンコードする', () => {
  expect(buildSearchPath(' C# 甲府 ')).toBe('/search?q=C%23+%E7%94%B2%E5%BA%9C');
  expect(buildSearchPath('  ')).toBe('/search');
});
