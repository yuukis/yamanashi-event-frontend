import { describe, it, expect } from 'vitest';
import { formatEventPeriod, formatEventPeriodLines, formatEventSeats, getEventCtaLabel, getEventSourceLabel } from './eventDetail';

describe('getEventSourceLabel', () => {
  it.each([
    ['https://kofu.connpass.com/event/1/', 'connpass'],
    ['https://connpass.com/event/1/', 'connpass'],
    ['https://notconnpass.com/event/1/', '開催ページ'],
    ['https://example.com/?u=connpass.com', '開催ページ'],
    ['', '開催ページ'],
  ])('%s は「%s」', (url, expected) => {
    expect(getEventSourceLabel(url)).toBe(expected);
  });
});

describe('formatEventPeriod', () => {
  const at = (...args: [number, number, number, number, number]) => new Date(args[0], args[1] - 1, args[2], args[3], args[4]);

  it.each([
    ['同じ日', at(2026, 12, 27, 17, 30), at(2026, 12, 27, 19, 5), '2026年12月27日(日) 17:30〜19:05'],
    ['日をまたぐ', at(2026, 12, 27, 10, 0), at(2026, 12, 28, 18, 0), '2026年12月27日(日) 10:00〜12月28日(月) 18:00'],
    ['年をまたぐ', at(2026, 12, 31, 22, 0), at(2027, 1, 1, 1, 0), '2026年12月31日(木) 22:00〜2027年1月1日(金) 1:00'],
    ['終了時刻がない', at(2026, 12, 27, 17, 30), at(2026, 12, 27, 17, 30), '2026年12月27日(日) 17:30〜'],
  ])('%s', (_label, start, end, expected) => {
    expect(formatEventPeriod(start, end)).toBe(expected);
  });
});

describe('formatEventPeriodLines', () => {
  const at = (...args: [number, number, number, number, number]) => new Date(args[0], args[1] - 1, args[2], args[3], args[4]);

  it.each([
    ['同じ日', at(2026, 12, 27, 17, 30), at(2026, 12, 27, 19, 5), ['2026年12月27日(日)', '17:30〜19:05']],
    ['日をまたぐ', at(2026, 12, 27, 10, 0), at(2026, 12, 28, 18, 0), ['2026年12月27日(日) 10:00〜', '12月28日(月) 18:00']],
    ['年をまたぐ', at(2026, 12, 31, 22, 0), at(2027, 1, 1, 1, 0), ['2026年12月31日(木) 22:00〜', '2027年1月1日(金) 1:00']],
    ['終了時刻がない', at(2026, 12, 27, 17, 30), at(2026, 12, 27, 17, 30), ['2026年12月27日(日)', '17:30〜']],
  ])('%s', (_label, start, end, expected) => {
    expect(formatEventPeriodLines(start, end)).toEqual(expected);
  });
});

describe('formatEventSeats', () => {
  it.each([
    [{ accepted: 12, limit: 20 }, false, '12人が参加予定 / 定員20人'],
    [{ accepted: 39, limit: 113 }, true, '申し込み39人 / 定員113人'],
    [{ accepted: 12, limit: null }, false, '12人が参加予定'],
    [{ accepted: 0, limit: 13 }, false, '定員13人'],
    [{ accepted: null, limit: null }, false, null],
    [{}, true, null],
  ])('%o(終了: %s)', (event, hasEnded, expected) => {
    expect(formatEventSeats(event, hasEnded)).toBe(expected);
  });
});

describe('getEventCtaLabel', () => {
  it.each([
    ['https://kofu.connpass.com/event/1/', false, 'connpassで詳細・申し込み'],
    ['https://kofu.connpass.com/event/1/', true, 'connpassで開催ページを見る'],
    ['https://example.com/', false, '開催ページで詳細・申し込み'],
    ['https://example.com/', true, '開催ページを見る'],
  ])('%s (終了: %s) は「%s」', (url, hasEnded, expected) => {
    expect(getEventCtaLabel(url, hasEnded)).toBe(expected);
  });
});
