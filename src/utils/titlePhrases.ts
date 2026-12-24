// タイトルを、途中で改行したくないまとまりに分ける。つなげると元の文字列に戻る。
// 文法は見ず、文字の種類の変わり目だけで判断する。
const TOKEN_PATTERN = /[（「『【([]*(?:[一-龠々]+|[ァ-ヶー]+|[ぁ-ん]+|[\p{Script=Latin}\p{M}0-9０-９.#+'-]+|[^（「『【([])?[＆&、。・，,：:！？!?）」』】)\]]*\s*/gu;

// 前の文字と合わせて1文字に見えるもの(濁点などの結合文字、絵文字をつなぐ文字、肌の色、旗の地域)
const JOINED_START = /^[\p{M}\u200d\p{Emoji_Modifier}\u{E0020}-\u{E007F}]/u;
const JOINER_END = /\u200d$/;
// 国旗の絵文字は2文字で1つ。その1文字目だけで終わっているか
const HALF_FLAG_END = /(?:^|\P{Regional_Indicator})(?:\p{Regional_Indicator}{2})*\p{Regional_Indicator}$/u;
const FLAG_START = /^\p{Regional_Indicator}/u;

const HIRAGANA_START = /^[ぁ-ん]/;
const HIRAGANA_END = /[ぁ-ん]$/;
const NUMBER_START = /^[#0-9０-９]/;
const DIGIT_END = /[0-9０-９]$/;
// 「お茶」の頭
const HONORIFIC = /^[おご]$/;
// 「もくもく会」の「会」
const GATHERING = /^会(?![一-龠])/;
const PHRASE_END = /[\s＆&、。・，,：:！？!?）」』】)\]]$/;

function isContinued(previous: string, token: string): boolean {
  // 途中に改行の目印が入ると、1つの絵文字が分かれて表示される
  if (JOINED_START.test(token) || JOINER_END.test(previous) || (FLAG_START.test(token) && HALF_FLAG_END.test(previous))) {
    return true;
  }
  if (PHRASE_END.test(previous)) {
    return false;
  }
  if (HIRAGANA_END.test(previous) && GATHERING.test(token)) {
    return true;
  }
  // 送りがなや助詞(「向け」「Webで」)、番号(「#58」「2026」)、数字のあとの単位(「10倍」)
  return HIRAGANA_START.test(token) || NUMBER_START.test(token) || DIGIT_END.test(previous) || HONORIFIC.test(previous);
}

export function splitTitlePhrases(title: string): string[] {
  const phrases: string[] = [];
  for (const token of title.match(TOKEN_PATTERN) ?? []) {
    const previous = phrases[phrases.length - 1];
    if (previous !== undefined && isContinued(previous, token)) {
      phrases[phrases.length - 1] = previous + token;
    } else if (token) {
      phrases.push(token);
    }
  }
  return phrases;
}
