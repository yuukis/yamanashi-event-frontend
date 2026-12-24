// タイトルを、途中で改行したくないまとまりに分ける。つなげると元の文字列に戻る。
// 文法は見ず、文字の種類の変わり目だけで判断する。
const TOKEN_PATTERN = /[（「『【([]*(?:[一-龠々]+|[ァ-ヶー]+|[ぁ-ん]+|[A-Za-z0-9０-９.#+'-]+|[^（「『【([])?[＆&、。・，,：:！？!?）」』】)\]]*\s*/gu;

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
