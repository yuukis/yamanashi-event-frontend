import { describe, expect, it } from 'vitest';
import { cleanText, fitScale, formatPeriod, layoutTitle, splitCharacters, TITLE_BOX_WITH_IMAGE, truncateToWidth, wrapTitle } from './text';

// 1文字の幅を10とする
const measure = (text: string) => splitCharacters(text).length * 10;

describe('wrapTitle', () => {
  it('言葉の途中では折り返さない', () => {
    expect(wrapTitle(measure, 'テック無尽 ふりかえり＆忘年会2026', 120, 3).lines).toEqual(['テック無尽 ふりかえり＆', '忘年会2026']);
  });

  it('1行に入らない長い言葉は文字ごとに折り返し、絵文字は分けない', () => {
    expect(wrapTitle(measure, 'アイウエオカキ', 30, 3).lines).toEqual(['アイウ', 'エオカ', 'キ']);
    expect(wrapTitle(measure, '👨‍💻👨‍💻👨‍💻', 20, 3).lines).toEqual(['👨‍💻👨‍💻', '👨‍💻']);
  });

  it('行数を超えたら「…」で終え、幅に収める', () => {
    const { lines, isTruncated } = wrapTitle(measure, 'アイウエオカキクケコ', 30, 2);
    expect(isTruncated).toBe(true);
    expect(lines).toEqual(['アイウ', 'エオ…']);
  });
});

describe('layoutTitle', () => {
  const measureAt = (size: number) => (text: string) => splitCharacters(text).length * size;

  it('入りきらないときは、切る前に文字を小さくする', () => {
    const title = 'ア'.repeat(40);
    const { size, lines } = layoutTitle(measureAt, title, TITLE_BOX_WITH_IMAGE);
    expect(size).toBeLessThan(40);
    expect(lines.join('')).toBe(title);
  });

  it('一番小さくしても入らなければ「…」で終える', () => {
    const { size, lines } = layoutTitle(measureAt, 'ア'.repeat(100), TITLE_BOX_WITH_IMAGE);
    expect(size).toBe(TITLE_BOX_WITH_IMAGE.minSize);
    expect(lines).toHaveLength(3);
    expect(lines[2]).toMatch(/…$/);
  });
});

describe('truncateToWidth', () => {
  it('入るときはそのまま、入らないときだけ切る', () => {
    expect(truncateToWidth(measure, '甲府', 20)).toBe('甲府');
    expect(truncateToWidth(measure, '甲府市', 20)).toBe('甲…');
  });
});

describe('formatPeriod', () => {
  it('日本時間で書く', () => {
    expect(formatPeriod('2026-12-26T23:30:00Z', '2026-12-27T10:05:00Z')).toEqual({ date: '2026/12/27(日)', time: '8:30〜19:05' });
  });

  it('日をまたぐときは終わりの日付、年をまたぐときは年も書く', () => {
    expect(formatPeriod('2011-05-21T13:00:00+09:00', '2011-05-22T17:00:00+09:00').time).toBe('13:00〜5/22');
    expect(formatPeriod('2026-12-31T22:00:00+09:00', '2027-01-01T06:00:00+09:00').time).toBe('22:00〜2027/1/1');
  });

  it('終わりの時刻が分からないときは書かない', () => {
    expect(formatPeriod('2026-12-27T17:30:00+09:00', '2026-12-27T17:30:00+09:00').time).toBe('17:30〜');
    expect(formatPeriod('2026-12-27T17:30:00+09:00', '').time).toBe('17:30〜');
  });
});

describe('cleanText', () => {
  it('見えない制御文字を除き、ふつうの空白は残す', () => {
    expect(cleanText('IoT縛りの勉強会\u0010! IoTLT\b')).toBe('IoT縛りの勉強会! IoTLT');
    expect(cleanText(null)).toBe('');
  });
});

describe('fitScale', () => {
  it('収まるときは縮めず、収まらないときだけ縮める', () => {
    expect(fitScale((scale) => 100 * scale, 100)).toBe(1);
    const scale = fitScale((ratio) => 125 * ratio, 100);
    expect(scale).toBe(0.8);
  });
});
