import { describe, it, expect } from 'vitest';
import { splitTitlePhrases } from './titlePhrases';

describe('splitTitlePhrases', () => {
  it.each([
    ['テック無尽 ふりかえり＆忘年会2026', ['テック', '無尽 ', 'ふりかえり＆', '忘年会2026']],
    ['コーダー道場甲府#58', ['コーダー', '道場甲府#58']],
    ['懇親会（学生向け）', ['懇親会', '（学生向け）']],
    ['「10倍ラクするWebで使う」', ['「10倍', 'ラクする', 'Webで', '使う」']],
    ['お茶会', ['お茶会']],
    ['もくもく会 #8', ['もくもく会 ', '#8']],
    ['in Kofu, vol.9', ['in ', 'Kofu, ', 'vol.9']],
  ])('%s を、単語の途中で切れないまとまりに分ける', (title, phrases) => {
    expect(splitTitlePhrases(title)).toEqual(phrases);
  });

  it.each(['', '（', '「」', '🍺乾杯！！ [LT] #1 / C++ & C#', '第１０回　もくもく会（）'])('つなげると元の「%s」に戻る', (title) => {
    expect(splitTitlePhrases(title).join('')).toBe(title);
  });
});
