import { describe, expect, it } from 'vitest';
import { makeEvent } from '../src/test/fixtures';
import {
  buildGroupOgpPath,
  getGroupOgpContentVersion,
  getGroupOgpVersion,
  parseGroupOgpFile,
  rankGroupKeywords,
  selectGroupOgpKeywords,
} from './groupOgp';

const group = { key: 'jaws-ug-yamanashi', title: 'JAWS-UG山梨', sub_title: 'AWS のコミュニティ', image_url: 'https://media.connpass.com/logo.png' };
const ranked = ['AWS', '初心者歓迎', 'LT会'];

describe('rankGroupKeywords', () => {
  it('直近20件のイベントのキーワードを多い順に並べ、中止のイベントは数えない', () => {
    const events = [
      makeEvent({ uid: 'cancelled', open_status: 'cancelled', keywords: ['中止', '中止2'] }),
      makeEvent({ uid: 'a', keywords: ['AWS', 'LT会'] }),
      makeEvent({ uid: 'b', keywords: ['AWS'] }),
      ...Array.from({ length: 17 }, (_, i) => makeEvent({ uid: `c${i}`, keywords: ['AWS'] })),
      makeEvent({ uid: 'old', keywords: ['古い', '古い2'] }),
    ];
    expect(rankGroupKeywords(events)).toEqual(['AWS', 'LT会']);
  });

  it('中止を含めて20件を切り出すので、中止の分だけ21件目以降を足さない', () => {
    // ページ(1ページ目の20件)とページの案内・画像サーバー(20件を取る)が同じ版になるよう、
    // 中止で減った分を21件目から補わない
    const first = [
      makeEvent({ uid: 'cancelled', open_status: 'cancelled', keywords: ['中止'] }),
      ...Array.from({ length: 19 }, (_, i) => makeEvent({ uid: `n${i}`, keywords: ['AWS'] })),
    ];
    const next = makeEvent({ uid: 'next', keywords: ['古い'] });
    expect(rankGroupKeywords([...first, next])).toEqual(rankGroupKeywords(first));
    expect(rankGroupKeywords([...first, next])).toEqual(['AWS']);
  });
});

describe('selectGroupOgpKeywords', () => {
  it('どこにでも付く語を除いてから、5件までにする', () => {
    const keywords = ['初心者歓迎', 'Perl', '交流会', 'LT会', 'AI', 'TypeScript', 'Go'];
    expect(selectGroupOgpKeywords(keywords, new Set(['初心者歓迎']))).toEqual(['Perl', '交流会', 'LT会', 'AI', 'TypeScript']);
  });
});

describe('getGroupOgpVersion', () => {
  const version = getGroupOgpVersion(group, ranked);

  it.each([
    [{ title: 'JAWS-UG 山梨' }, ranked],
    [{ sub_title: null }, ranked],
    [{ image_url: 'https://media.connpass.com/new.png' }, ranked],
    [{}, ['初心者歓迎', 'AWS', 'LT会']],
  ])('画像に出る内容が変わると変わる: %o %o', (change, keywords) => {
    expect(getGroupOgpVersion({ ...group, ...change }, keywords)).not.toBe(version);
  });

  it('11位より下のキーワードが変わっても変わらない', () => {
    const many = Array.from({ length: 12 }, (_, i) => `k${i}`);
    expect(getGroupOgpVersion(group, [...many.slice(0, 10), 'x'])).toBe(getGroupOgpVersion(group, many));
  });

  it('保存の名前の版は、実際に出すキーワードで変わる', () => {
    expect(getGroupOgpContentVersion(group, ['AWS'])).not.toBe(getGroupOgpContentVersion(group, ['AWS', '初心者歓迎']));
  });
});

describe('buildGroupOgpPath / parseGroupOgpFile', () => {
  it('コミュニティのキーをファイル名にする', () => {
    expect(buildGroupOgpPath(group, ranked)).toMatch(/^\/ogp\/group\/jaws-ug-yamanashi\.jpg\?v=[0-9a-z]+$/);
    expect(parseGroupOgpFile('jaws-ug-yamanashi.jpg')).toEqual({ key: 'jaws-ug-yamanashi' });
  });

  it('ファイル名に使えない文字を含むキーには作らない', () => {
    expect(buildGroupOgpPath({ ...group, key: 'a/b' }, ranked)).toBeNull();
    expect(buildGroupOgpPath({ ...group, key: '山梨' }, ranked)).toBeNull();
  });

  it.each(['a.png', '..%2Fx.jpg', 'a/b.jpg', '.jpg'])('知らない形の名前 %s は受け付けない', (file) => {
    expect(parseGroupOgpFile(file)).toBeNull();
  });
});
