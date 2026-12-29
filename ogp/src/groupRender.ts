import { createCanvas, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import type { OgpGroup } from '../../shared/groupOgp';
import { getGroupInitial } from '../../src/utils/communityLogo';
import { dominantEdgeColor } from '../../src/utils/recapLogo';
import { REGION_NAME } from '../../src/utils/site';
import { BAR_HEIGHT, COLORS, createBaseCanvas, decodeImage, drawFooter, encodeJpeg, FOOTER_TOP, LEFT, registerFonts, RIGHT, setFont } from './render';
import { cleanText, truncateToWidth, wrapTitle } from './text';

// コミュニティのページ(/groups/…)を共有したときの画像。左にロゴ、右に名前とキーワード。
// 次回のイベントや草は載せない(共有先が何日も保存するので古くなる)。

export type GroupRenderer = (group: OgpGroup, keywords: string[], logo: Buffer | null) => Promise<Buffer>;

// サイトの色(src/theme.tsx)に合わせる
const GROUP_COLORS = {
  label: '#1a6f88',
  // ページの帯のキーワードと同じ、淡い地(bg.tint)と文字(fg.secondary = gray.700)
  chip: '#efebe3',
  chipText: '#2d3748',
  // サイトのロゴ枠(CommunityLogo)と同じ線(border.default)と、ロゴが無いときの地(bg.muted)と頭文字(fg.muted)
  frameBorder: '#e2e8f0',
  initialBackground: '#edf2f7',
  initial: '#4a5568',
};

const CENTER_Y = (BAR_HEIGHT + FOOTER_TOP) / 2;
const LOGO = { size: 232, radius: 32, padding: 14 };
const TEXT_LEFT = LEFT + LOGO.size + 52;
const TEXT_WIDTH = RIGHT - TEXT_LEFT;
const LABEL = { size: 26, height: 48 };
const NAME = { maxSize: 64, minSize: 44, step: 4, oneLineMinSize: 60, lineHeight: 1.3 };
const SUB_TITLE = { size: 28, lineHeight: 1.5, gap: 14, maxLines: 2 };
const CHIP = { size: 24, height: 44, padding: 18, gap: 12, maxTextWidth: 260, marginTop: 28 };
const EDGE_SAMPLE_SIZE = 24;

// サイトのロゴ枠(CommunityLogo)と同じく、ロゴの外周の色で枠を塗り伸ばす
function edgeColor(logo: Image): string {
  const canvas = createCanvas(EDGE_SAMPLE_SIZE, EDGE_SAMPLE_SIZE);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(logo, 0, 0, EDGE_SAMPLE_SIZE, EDGE_SAMPLE_SIZE);
  return dominantEdgeColor(ctx.getImageData(0, 0, EDGE_SAMPLE_SIZE, EDGE_SAMPLE_SIZE).data, EDGE_SAMPLE_SIZE);
}

// ロゴが無いときも枠は出し、名前の頭文字(「山梨」は飛ばす)で見分けられるようにする
function drawLogo(ctx: SKRSContext2D, logo: Image | null, name: string): void {
  const { size, radius, padding } = LOGO;
  const x = LEFT;
  const y = CENTER_Y - size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, radius);
  ctx.fillStyle = logo ? edgeColor(logo) : GROUP_COLORS.initialBackground;
  ctx.fill();
  ctx.clip();
  if (logo) {
    const inner = size - padding * 2;
    const scale = Math.min(inner / logo.width, inner / logo.height);
    const width = logo.width * scale;
    const height = logo.height * scale;
    ctx.drawImage(logo, x + (size - width) / 2, y + (size - height) / 2, width, height);
  } else {
    // サイトの頭文字と同じく、英数字は Nunito、日本語は Zen Maru Gothic
    ctx.font = `${Math.round(size * 0.42)}px OgpNunitoExtraBold, OgpZenMaruBold, OgpNotoBold`;
    ctx.fillStyle = GROUP_COLORS.initial;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getGroupInitial(name), x + size / 2, y + size / 2 + 4);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, size - 2, size - 2, radius - 1);
  ctx.lineWidth = 2;
  ctx.strokeStyle = GROUP_COLORS.frameBorder;
  ctx.stroke();
}

// 名前は大きく。入らなければ2行まで、それでも入らなければ縮める
function layoutName(ctx: SKRSContext2D, name: string): { size: number; lines: string[] } {
  const measure = (text: string) => ctx.measureText(text).width;
  let lines: string[] = [];
  for (let size = NAME.maxSize; size >= NAME.minSize; size -= NAME.step) {
    setFont(ctx, 'Bold', size);
    const wrapped = wrapTitle(measure, name, TEXT_WIDTH, size >= NAME.oneLineMinSize ? 1 : 2);
    lines = wrapped.lines;
    if (!wrapped.isTruncated || size - NAME.step < NAME.minSize) {
      return { size, lines };
    }
  }
  return { size: NAME.minSize, lines };
}

// 1行に入るぶんだけ並べ、はみ出すものは出さない
function layoutChips(ctx: SKRSContext2D, keywords: string[]): { text: string; width: number }[] {
  setFont(ctx, 'Medium', CHIP.size);
  const measure = (text: string) => ctx.measureText(text).width;
  const chips: { text: string; width: number }[] = [];
  let used = 0;
  for (const keyword of keywords) {
    const text = truncateToWidth(measure, cleanText(keyword), CHIP.maxTextWidth);
    if (!text) {
      continue;
    }
    const width = measure(text) + CHIP.padding * 2;
    const next = used + (chips.length > 0 ? CHIP.gap : 0) + width;
    if (next > TEXT_WIDTH) {
      break;
    }
    chips.push({ text, width });
    used = next;
  }
  return chips;
}

function drawText(ctx: SKRSContext2D, group: OgpGroup, keywords: string[]): void {
  const name = layoutName(ctx, cleanText(group.title));
  setFont(ctx, 'Medium', SUB_TITLE.size);
  const subTitle = cleanText(group.sub_title);
  const subLines = subTitle
    ? wrapTitle((text) => ctx.measureText(text).width, subTitle, TEXT_WIDTH, SUB_TITLE.maxLines).lines
    : [];
  const chips = layoutChips(ctx, keywords);

  const nameLineHeight = name.size * NAME.lineHeight;
  const subLineHeight = SUB_TITLE.size * SUB_TITLE.lineHeight;
  const height = LABEL.height
    + name.lines.length * nameLineHeight
    + (subLines.length > 0 ? SUB_TITLE.gap + subLines.length * subLineHeight : 0)
    + (chips.length > 0 ? CHIP.marginTop + CHIP.height : 0);
  let y = CENTER_Y - height / 2;

  setFont(ctx, 'Medium', LABEL.size);
  ctx.fillStyle = GROUP_COLORS.label;
  ctx.fillText(`${REGION_NAME}のITコミュニティ`, TEXT_LEFT, y + 30);
  y += LABEL.height;

  setFont(ctx, 'Bold', name.size);
  ctx.fillStyle = COLORS.text;
  for (const line of name.lines) {
    ctx.fillText(line, TEXT_LEFT, y + nameLineHeight / 2 + name.size * 0.36);
    y += nameLineHeight;
  }

  if (subLines.length > 0) {
    y += SUB_TITLE.gap;
    setFont(ctx, 'Medium', SUB_TITLE.size);
    ctx.fillStyle = COLORS.subText;
    for (const line of subLines) {
      ctx.fillText(line, TEXT_LEFT, y + subLineHeight / 2 + SUB_TITLE.size * 0.36);
      y += subLineHeight;
    }
  }

  if (chips.length > 0) {
    y += CHIP.marginTop;
    let x = TEXT_LEFT;
    setFont(ctx, 'Medium', CHIP.size);
    for (const chip of chips) {
      // 押せない札なので、ページと同じく枠線なしの淡い地にする
      ctx.fillStyle = GROUP_COLORS.chip;
      ctx.beginPath();
      ctx.roundRect(x, y, chip.width, CHIP.height, CHIP.height / 2);
      ctx.fill();
      ctx.fillStyle = GROUP_COLORS.chipText;
      ctx.fillText(chip.text, x + CHIP.padding, y + CHIP.height / 2 + CHIP.size * 0.36);
      x += chip.width + CHIP.gap;
    }
  }
}

export function createGroupRenderer(fontsDir: string): GroupRenderer {
  registerFonts(fontsDir);

  return async (group, keywords, logoData) => {
    const logo = await decodeImage(logoData);
    const { canvas, ctx } = createBaseCanvas();
    drawLogo(ctx, logo, cleanText(group.title));
    drawText(ctx, group, keywords);
    drawFooter(ctx);
    return encodeJpeg(canvas);
  };
}
