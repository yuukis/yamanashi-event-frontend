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

  it.each([
    ['👨‍💻もくもく会', ['👨‍💻']],
    ['👩🏽‍🚀と❤️‍🔥', ['👩🏽‍🚀', '❤️‍🔥']],
    ['🇯🇵🇺🇸勉強会', ['🇯🇵', '🇺🇸']],
    ['🏴󠁧󠁢󠁥󠁮󠁧󠁿1️⃣回目！️', ['🏴󠁧󠁢󠁥󠁮󠁧󠁿', '1️⃣', '！️']],
    ['Cafe\u0301 re\u0301sume\u0301 カ\u3099イト\u3099', ['Cafe\u0301', 're\u0301sume\u0301', 'カ\u3099', 'ト\u3099']],
  ])('「%s」の、1文字に見えるものを分けない', (title, characters) => {
    const phrases = splitTitlePhrases(title);
    expect(phrases.join('')).toBe(title);
    for (const character of characters) {
      expect(phrases.some((phrase) => phrase.includes(character))).toBe(true);
    }
  });

  it('アクセント付きの単語を途中で切らない', () => {
    expect(splitTitlePhrases('Café résumé')).toEqual(['Café ', 'résumé']);
  });

  it.each(['', '（', '「」', '🍺乾杯！！ [LT] #1 / C++ & C#', '第１０回　もくもく会（）'])('つなげると元の「%s」に戻る', (title) => {
    expect(splitTitlePhrases(title).join('')).toBe(title);
  });
});
