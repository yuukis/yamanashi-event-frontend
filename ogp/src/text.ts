import { splitTitlePhrases } from '../../src/utils/titlePhrases';

// 画像に入れる文字の折り返しと、日時の書き方。描画ライブラリには頼らない。

export type Measure = (text: string) => number;

// 名前やタイトルに混じった、見えない制御文字を除く。そのまま描くと四角い記号になる。
export function cleanText(text: string | null | undefined): string {
  return (text ?? '').replace(/[\t\r\n]+/g, ' ').replace(/\p{Cc}+/gu, '').replace(/ {2,}/g, ' ').trim();
}

const segmenter = new Intl.Segmenter('ja');

export function splitCharacters(text: string): string[] {
  return Array.from(segmenter.segment(text), ({ segment }) => segment);
}

function appendEllipsis(measure: Measure, text: string, maxWidth: number): string {
  const characters = splitCharacters(text.trimEnd());
  while (characters.length > 0 && measure(`${characters.join('').trimEnd()}…`) > maxWidth) {
    characters.pop();
  }
  return `${characters.join('').trimEnd()}…`;
}

export function truncateToWidth(measure: Measure, text: string, maxWidth: number): string {
  return measure(text) <= maxWidth ? text : appendEllipsis(measure, text, maxWidth);
}

export type WrappedText = { lines: string[]; isTruncated: boolean };

// 言葉の途中ではなるべく折り返さない
export function wrapTitle(measure: Measure, title: string, maxWidth: number, maxLines: number): WrappedText {
  const lines = [''];
  const fits = (text: string) => {
    const joined = lines[lines.length - 1] + text;
    if (measure(joined.trimEnd()) > maxWidth) {
      return false;
    }
    lines[lines.length - 1] = joined;
    return true;
  };

  for (const phrase of splitTitlePhrases(title)) {
    if (fits(phrase)) {
      continue;
    }
    if (lines[lines.length - 1]) {
      lines.push('');
    }
    if (fits(phrase)) {
      continue;
    }
    // 1行に入らない長い言葉は、文字ごとに折り返す
    for (const character of splitCharacters(phrase)) {
      if (!fits(character)) {
        lines.push(character);
      }
    }
  }

  if (lines.length <= maxLines) {
    return { lines: lines.map((line) => line.trim()), isTruncated: false };
  }
  const rest = lines.slice(maxLines - 1).join('');
  return {
    lines: [...lines.slice(0, maxLines - 1).map((line) => line.trim()), appendEllipsis(measure, rest, maxWidth)],
    isTruncated: true,
  };
}

const TITLE_MAX_LINES = 3;
const TITLE_SIZE_STEP = 2;

export type TitleBox = { width: number; minSize: number; sizes: (length: number) => number };

// 画像があるときは左半分、ないときは横いっぱいに置く
export const TITLE_BOX_WITH_IMAGE: TitleBox = {
  width: 524,
  minSize: 32,
  sizes: (length) => (length > 34 ? 40 : length > 16 ? 46 : 52),
};
export const TITLE_BOX_FULL: TitleBox = {
  width: 1080,
  minSize: 44,
  sizes: (length) => (length > 40 ? 52 : length > 24 ? 60 : 68),
};

// 全部入るまで文字を小さくし、それでも入らなければ「…」で切る
export function layoutTitle(measureAt: (size: number) => Measure, title: string, box: TitleBox): { size: number; lines: string[] } {
  let size = box.sizes(splitCharacters(title).length);
  for (;;) {
    const { lines, isTruncated } = wrapTitle(measureAt(size), title, box.width, TITLE_MAX_LINES);
    if (!isTruncated || size - TITLE_SIZE_STEP < box.minSize) {
      return { size, lines };
    }
    size -= TITLE_SIZE_STEP;
  }
}

// 幅に収まる倍率を、大きいほうから探す
export function fitScale(measureAt: (scale: number) => number, maxWidth: number): number {
  let percent = 100;
  while (percent > 50 && measureAt(percent / 100) > maxWidth) {
    percent -= 2;
  }
  return percent / 100;
}

// サーバーの時間帯によらず日本時間で書くため、9時間ずらして UTC の値を読む
function toJst(iso: string): Date {
  return new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
}

function formatTime(date: Date): string {
  return `${date.getUTCHours()}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

export function formatPeriod(startedAt: string, endedAt: string): { date: string; time: string } {
  const start = toJst(startedAt);
  const end = toJst(endedAt);
  const year = start.getUTCFullYear();
  const date = `${year}/${start.getUTCMonth() + 1}/${start.getUTCDate()}(${'日月火水木金土'[start.getUTCDay()]})`;
  const from = `${formatTime(start)}〜`;
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
    return { date, time: from };
  }
  if (start.toISOString().slice(0, 10) === end.toISOString().slice(0, 10)) {
    return { date, time: from + formatTime(end) };
  }
  const endYear = end.getUTCFullYear() === year ? '' : `${end.getUTCFullYear()}/`;
  return { date, time: `${from}${endYear}${end.getUTCMonth() + 1}/${end.getUTCDate()}` };
}
