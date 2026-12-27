// サイト内検索の文字の比べ方。全角と半角、大文字と小文字、ひらがなとカタカナ、「é」と「e」を区別しない。

// 見た目の1文字(濁点や記号が後ろに付くものは、それも含める)。
// 半角カナの濁点(ﾞﾟ)も前の文字と一緒にしないと、「ﾌﾟ」が「プ」にそろわない。
const CLUSTER_PATTERN = /[\s\S][\u0300-\u036f\u3099\u309a\uff9e\uff9f]*/gu;
const LATIN_MARKS_PATTERN = /[\u0300-\u036f]/g;
const KATAKANA_PATTERN = /[\u30a1-\u30f6]/g;
const KATAKANA_TO_HIRAGANA = 0x60;

export function foldText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(LATIN_MARKS_PATTERN, '')
    .normalize('NFC')
    .replace(KATAKANA_PATTERN, (char) => String.fromCharCode(char.charCodeAt(0) - KATAKANA_TO_HIRAGANA));
}

// 英語の表記とカタカナの読み。どちらで入力しても、両方を探す。
// API がキーワードの別名を返すまでのつなぎ。語の管理は API の辞書(app/keywords.yaml)に寄せたいので、
// ここには、実際に困る語だけを足す(yamanashi-event-api の Issue 47)。
const SPELLINGS: string[][] = [
  ['Android', 'アンドロイド'],
  ['Arduino', 'アルデュイーノ'],
  ['CoderDojo', 'コーダー道場'],
  ['Docker', 'ドッカー'],
  ['Excel', 'エクセル'],
  ['GitHub', 'ギットハブ'],
  ['JavaScript', 'ジャバスクリプト'],
  ['kintone', 'キントーン'],
  ['Linux', 'リナックス'],
  ['Meetup', 'ミートアップ'],
  ['Python', 'パイソン'],
  ['Raspberry Pi', 'ラズベリーパイ', 'ラズパイ'],
  ['Ruby', 'ルビー'],
  ['Scratch', 'スクラッチ'],
  ['shingen', 'シンゲン'],
  ['SORACOM', 'ソラコム'],
  ['Web', 'ウェブ'],
  ['WordPress', 'ワードプレス'],
].map((spellings) => spellings.map(foldText));

// 検索語の1語。同じ意味のつづりのどれかがあれば、当たったとみなす。
export type SearchTerm = string[];

const SPACED_SPELLINGS = SPELLINGS.flat().filter((spelling) => spelling.includes(' '));

// 空白(全角も)で区切った語ごとに分ける。「Raspberry Pi」のように空白を含むつづりは、1語として扱う。
export function parseSearchQuery(query: string): SearchTerm[] {
  let rest = ` ${foldText(query).split(/\s+/).filter(Boolean).join(' ')} `;
  const words: string[] = [];
  for (const spelling of SPACED_SPELLINGS) {
    // 前後の空白ごと比べ、「raspberry pico」の途中では当てない
    if (rest.includes(` ${spelling} `)) {
      words.push(spelling);
      rest = rest.split(` ${spelling} `).join(' ');
    }
  }
  return [...new Set([...words, ...rest.split(' ').filter(Boolean)])]
    .map((term) => SPELLINGS.find((spellings) => spellings.includes(term)) ?? [term]);
}

// 日本語の変換中に、かなになる前の打ちかけのローマ字(「もくｍ」の「ｍ」)を除く。
// そのまま探すと、1文字打つたびに「見つかりません」と結果が入れ替わる。
export function dropUnfinishedRomaji(text: string): string {
  // 後読み (?<=) は、古い Safari でサイト全体が動かなくなるので使わない
  return text.replace(/[ａ-ｚＡ-Ｚ]+$/, '').replace(/([ぁ-ゖァ-ヺー一-龠々])[a-zA-Z]+$/, '$1');
}

// 'word': 英数字で始まる語は、単語の先頭からだけ当てる(「go」で Django を出さない)
// 'anywhere': 単語の途中でも当てる(コミュニティ名。「AWS」で JAWS-UG山梨 を出す)
export type SearchMode = 'word' | 'anywhere';

const ALNUM_PATTERN = /[a-z0-9]/;

function findMatches(folded: string, spelling: string, mode: SearchMode): number[] {
  const positions: number[] = [];
  let index = folded.indexOf(spelling);
  while (index !== -1) {
    const isInsideWord = index > 0 && ALNUM_PATTERN.test(spelling[0]) && ALNUM_PATTERN.test(folded[index - 1]);
    if (mode === 'anywhere' || !isInsideWord) {
      positions.push(index);
      index = folded.indexOf(spelling, index + spelling.length);
    } else {
      index = folded.indexOf(spelling, index + 1);
    }
  }
  return positions;
}

export function matchesSearchTerm(text: string | null | undefined, term: SearchTerm, mode: SearchMode = 'word'): boolean {
  if (!text) {
    return false;
  }
  const folded = foldText(text);
  return term.some((spelling) => findMatches(folded, spelling, mode).length > 0);
}

export type HighlightPart = { text: string; isMatch: boolean };

// 当たった部分に色を付けるため、元の文字のまま、当たった部分とそれ以外に分ける。
export function splitByMatches(text: string, terms: SearchTerm[], mode: SearchMode = 'word'): HighlightPart[] {
  const clusters = text.match(CLUSTER_PATTERN) ?? [];
  // 文字をそろえると長さが変わることがある(「㈱」→「(株)」)ので、そろえた後の位置から元の文字をたどれるようにする
  let folded = '';
  const clusterIndexes: number[] = [];
  clusters.forEach((cluster, index) => {
    const part = foldText(cluster);
    folded += part;
    clusterIndexes.push(...Array.from({ length: part.length }, () => index));
  });

  const matched = new Set<number>();
  for (const spelling of terms.flat()) {
    for (const position of findMatches(folded, spelling, mode)) {
      clusterIndexes.slice(position, position + spelling.length).forEach((index) => matched.add(index));
    }
  }

  const parts: HighlightPart[] = [];
  clusters.forEach((cluster, index) => {
    const isMatch = matched.has(index);
    const last = parts[parts.length - 1];
    if (last && last.isMatch === isMatch) {
      last.text += cluster;
    } else {
      parts.push({ text: cluster, isMatch });
    }
  });
  return parts;
}
