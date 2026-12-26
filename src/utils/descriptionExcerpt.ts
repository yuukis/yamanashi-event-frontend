import { htmlToTextBlocks, type TextBlock } from './htmlText';

// 全角・半角や空白の違いは、同じ文言とみなす
function normalize(text: string): string {
  return text.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

// 説明文の冒頭がタイトルやキャッチコピーの繰り返しなら省く。すぐ近くに出ているので、
// 限られた行数を本文に使う。それしか書かれていないときは、そのまま出す。
function dropRepeatedLead(blocks: TextBlock[], shownTexts: string[]): TextBlock[] {
  const shown = new Set(shownTexts.filter(Boolean).map(normalize));
  const start = blocks.findIndex(({ text }) => !shown.has(normalize(text)));
  return start > 0 ? blocks.slice(start) : blocks;
}

// 説明文のHTMLから、頭の maxChars 文字ぶんの段落を取り出す。全部は見せず、続きは
// 主催者のページで読んでもらうための抜粋で、隠れる部分まで読み上げられないよう描画する量もおさえる。
export function takeDescriptionExcerpt(
  html: string,
  shownTexts: string[],
  maxChars: number,
): { blocks: TextBlock[]; isCut: boolean } {
  const blocks: TextBlock[] = [];
  let rest = maxChars;
  for (const block of dropRepeatedLead(htmlToTextBlocks(html), shownTexts)) {
    if (rest <= 0) {
      return { blocks, isCut: true };
    }
    blocks.push({ ...block, text: block.text.slice(0, rest) });
    if (block.text.length > rest) {
      return { blocks, isCut: true };
    }
    rest -= block.text.length;
  }
  return { blocks, isCut: false };
}
