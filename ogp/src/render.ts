import { join } from 'node:path';
import { createCanvas, GlobalFonts, loadImage, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import { EVENT_OGP_HEIGHT as HEIGHT, EVENT_OGP_WIDTH as WIDTH, type OgpEvent } from '../../shared/eventOgp';
import { readImageSize } from './imageSize';
import { cleanText, fitScale, formatPeriod, layoutTitle, TITLE_BOX_FULL, TITLE_BOX_WITH_IMAGE, truncateToWidth } from './text';
import { SITE_NAME_EMPHASIS, SITE_NAME_REST } from '../../src/utils/site';

export const COLORS = {
  background: '#ffffff',
  bars: ['#ff6f61', '#7cc36a', '#3aa9d0'],
  text: '#1a202c',
  subText: '#4a5568',
  date: '#1a6f88',
  // サイトの地と同じ生成り(src/theme.tsx の bg.page)
  footer: '#f7f5f0',
  imageBackground: '#edf2f7',
  cancelled: '#c53030',
};

export const BAR_HEIGHT = 14;
export const LEFT = 60;
export const RIGHT = WIDTH - 60;
// X は共有カードの左下、端から少し離れたところにタイトルを重ねて表示する。
// その文字がフッターの上下中央あたりに来る高さにし、左側には何も置かない。
const FOOTER_HEIGHT = 120;
export const FOOTER_TOP = HEIGHT - FOOTER_HEIGHT;
const CONTENT_CENTER_Y = 312;
const IMAGE = { x: 628, y: CONTENT_CENTER_Y - 156, width: 512, height: 312, radius: 18 };
const LOGO = { y: 34, height: 80, maxWidth: 160, radius: 16 };
const PERIOD_GAP = 14;
const JPEG_QUALITY = 88;
// 縦横がこれより大きい画像は、展開するとメモリを使い切るおそれがあるため使わない
const MAX_IMAGE_PIXELS = 4096 * 4096;

export type Weight = 'Regular' | 'Medium' | 'Bold';

export type Renderer = (event: OgpEvent, image: Buffer | null, logo: Buffer | null) => Promise<Buffer>;

let registeredFontsDir: string | null = null;

// イベントとコミュニティの描画で1回だけ読み込む
export function registerFonts(dir: string): void {
  if (registeredFontsDir === dir) {
    return;
  }
  for (const [file, family] of [
    ['Roboto-Regular.woff2', 'OgpRobotoRegular'],
    ['Roboto-Medium.woff2', 'OgpRobotoMedium'],
    ['Roboto-Bold.woff2', 'OgpRobotoBold'],
    ['NotoSansJP-Medium.otf', 'OgpNotoMedium'],
    ['NotoSansJP-Bold.otf', 'OgpNotoBold'],
    ['NotoColorEmoji.ttf', 'OgpEmoji'],
    ['Nunito-ExtraBold.woff2', 'OgpNunitoExtraBold'],
    ['ZenMaruGothic-Bold.ttf', 'OgpZenMaruBold'],
  ]) {
    if (!GlobalFonts.registerFromPath(join(dir, file), family)) {
      throw new Error(`フォントを読み込めません: ${file}`);
    }
  }
  registeredFontsDir = dir;
}

export function setFont(ctx: SKRSContext2D, weight: Weight, size: number): void {
  const japanese = weight === 'Bold' ? 'OgpNotoBold' : 'OgpNotoMedium';
  ctx.font = `${size}px OgpRoboto${weight}, ${japanese}, OgpEmoji`;
}

// 使えない画像は、それだけを省く
export async function decodeImage(data: Buffer | null): Promise<Image | null> {
  if (!data) {
    return null;
  }
  const size = readImageSize(data);
  if (!size || size.width * size.height > MAX_IMAGE_PIXELS) {
    console.error('unsupported image', size);
    return null;
  }
  try {
    return await loadImage(data);
  } catch (err) {
    console.error('failed to decode image', err);
    return null;
  }
}

export function clipRoundRect(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.clip();
}

function drawCentered(ctx: SKRSContext2D, image: Image, centerX: number, centerY: number, scale: number): void {
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, centerX - width / 2, centerY - height / 2, width, height);
}

function drawEventImage(ctx: SKRSContext2D, image: Image): void {
  const { x, y, width, height, radius } = IMAGE;
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  ctx.save();
  clipRoundRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = COLORS.imageBackground;
  ctx.fillRect(x, y, width, height);
  // 画像は切り取らずに全体を見せ、余ったところは同じ画像をぼかして埋める
  ctx.globalAlpha = 0.6;
  ctx.filter = 'blur(24px)';
  drawCentered(ctx, image, centerX, centerY, Math.max((width * 1.2) / image.width, (height * 1.2) / image.height));
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  drawCentered(ctx, image, centerX, centerY, Math.min(width / image.width, height / image.height));
  ctx.restore();
}

function drawGroup(ctx: SKRSContext2D, name: string, logo: Image | null): void {
  let x = LEFT;
  if (logo) {
    // 横長のロゴは、小さくなりすぎないよう幅を広げる
    const { y, height, maxWidth, radius } = LOGO;
    const scale = Math.min(maxWidth / logo.width, height / logo.height);
    const width = Math.max(logo.width * scale, height);
    ctx.save();
    clipRoundRect(ctx, x, y, width, height, radius);
    drawCentered(ctx, logo, x + width / 2, y + height / 2, scale);
    ctx.restore();
    x += width + 20;
  }
  setFont(ctx, 'Bold', 38);
  ctx.fillStyle = COLORS.text;
  ctx.fillText(truncateToWidth((text) => ctx.measureText(text).width, name, RIGHT - x), x, LOGO.y + LOGO.height / 2 + 14);
}

export function drawFooter(ctx: SKRSContext2D): void {
  ctx.fillStyle = COLORS.footer;
  ctx.fillRect(0, FOOTER_TOP, WIDTH, FOOTER_HEIGHT);
  const size = 32;
  const baseline = FOOTER_TOP + FOOTER_HEIGHT / 2 + size * 0.36;
  let x = RIGHT;
  ctx.fillStyle = COLORS.text;
  for (const [text, weight] of [[SITE_NAME_REST, 'Regular'], [SITE_NAME_EMPHASIS, 'Bold']] as const) {
    setFont(ctx, weight, size);
    x -= ctx.measureText(text).width;
    ctx.fillText(text, x, baseline);
  }
}

function drawDetails(ctx: SKRSContext2D, event: OgpEvent, hasImage: boolean): void {
  const box = hasImage ? TITLE_BOX_WITH_IMAGE : TITLE_BOX_FULL;
  const measure = (text: string) => ctx.measureText(text).width;
  const { size, lines } = layoutTitle((titleSize) => {
    setFont(ctx, 'Bold', titleSize);
    return measure;
  }, cleanText(event.title), box);
  const place = cleanText(event.place || event.address);
  const lineHeight = size * 1.35;
  const height = 74 + lines.length * lineHeight + (place ? 62 : 0);
  let y = CONTENT_CENTER_Y - height / 2;

  let x = LEFT;
  const isCancelled = event.open_status === 'cancelled';
  if (isCancelled) {
    ctx.fillStyle = COLORS.cancelled;
    ctx.beginPath();
    ctx.roundRect(x, y + 6, 88, 46, 8);
    ctx.fill();
    setFont(ctx, 'Bold', 30);
    ctx.fillStyle = COLORS.background;
    ctx.fillText('中止', x + 14, y + 40);
    x += 104;
  }
  const { date, time } = formatPeriod(event.started_at, event.ended_at);
  const drawPeriodPart = (text: string, weight: Weight, partSize: number, color: string) => {
    setFont(ctx, weight, partSize);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 44);
    x += measure(text) + PERIOD_GAP;
  };
  const dateSize = isCancelled ? 36 : 44;
  const timeSize = isCancelled ? 26 : 30;
  // 年をまたぐときなど、長くて画像に隠れるときは縮める
  const periodEnd = hasImage ? IMAGE.x - 20 : RIGHT;
  const scale = fitScale((ratio) => {
    setFont(ctx, 'Bold', dateSize * ratio);
    const dateWidth = measure(date);
    setFont(ctx, 'Medium', timeSize * ratio);
    return dateWidth + PERIOD_GAP + measure(time);
  }, periodEnd - x);
  drawPeriodPart(date, 'Bold', dateSize * scale, COLORS.date);
  drawPeriodPart(time, 'Medium', timeSize * scale, COLORS.subText);
  y += 74;

  setFont(ctx, 'Bold', size);
  ctx.fillStyle = COLORS.text;
  for (const line of lines) {
    ctx.fillText(line, LEFT, y + lineHeight / 2 + size * 0.36);
    y += lineHeight;
  }

  if (place) {
    setFont(ctx, 'Medium', 28);
    ctx.fillStyle = COLORS.subText;
    ctx.fillText(truncateToWidth(measure, place, box.width), LEFT, y + 51);
  }
}

// 白い地と、上の3色の帯。イベントとコミュニティの画像で同じ
export function createBaseCanvas(): { canvas: Canvas; ctx: SKRSContext2D } {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const barWidth = WIDTH / COLORS.bars.length;
  COLORS.bars.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(index * barWidth, 0, barWidth, BAR_HEIGHT);
  });
  return { canvas, ctx };
}

export function createRenderer(fontsDir: string): Renderer {
  registerFonts(fontsDir);

  return async (event, imageData, logoData) => {
    const image = await decodeImage(imageData);
    const logo = await decodeImage(logoData);
    const { canvas, ctx } = createBaseCanvas();

    const groupName = cleanText(event.group_name);
    if (groupName) {
      drawGroup(ctx, groupName, logo);
    }
    drawDetails(ctx, event, image !== null);
    if (image) {
      drawEventImage(ctx, image);
    }
    drawFooter(ctx);
    return canvas.encode('jpeg', JPEG_QUALITY);
  };
}

export function encodeJpeg(canvas: Canvas): Promise<Buffer> {
  return canvas.encode('jpeg', JPEG_QUALITY);
}
