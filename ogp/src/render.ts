import { join } from 'node:path';
import { createCanvas, GlobalFonts, loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import { EVENT_OGP_HEIGHT as HEIGHT, EVENT_OGP_WIDTH as WIDTH, type OgpEvent } from '../../shared/eventOgp';
import { cleanText, formatPeriod, layoutTitle, TITLE_BOX_FULL, TITLE_BOX_WITH_IMAGE, truncateToWidth } from './text';

const COLORS = {
  background: '#ffffff',
  bars: ['#ff6f61', '#7cc36a', '#3aa9d0'],
  text: '#1a202c',
  subText: '#4a5568',
  date: '#1a6f88',
  // サイトの背景と同じ色
  footer: '#edf2f7',
  imageBackground: '#edf2f7',
  cancelled: '#c53030',
};

const LEFT = 60;
const RIGHT = WIDTH - 60;
// X は共有カードの左下、端から少し離れたところにタイトルを重ねて表示する。
// その文字がフッターの上下中央あたりに来る高さにし、左側には何も置かない。
const FOOTER_HEIGHT = 120;
const FOOTER_TOP = HEIGHT - FOOTER_HEIGHT;
const CONTENT_CENTER_Y = 312;
const IMAGE = { x: 628, y: CONTENT_CENTER_Y - 156, width: 512, height: 312, radius: 18 };
const LOGO = { y: 34, height: 80, maxWidth: 160, radius: 16 };
const JPEG_QUALITY = 88;

type Weight = 'Regular' | 'Medium' | 'Bold';

export type Renderer = (event: OgpEvent, image: Buffer | null, logo: Buffer | null) => Promise<Buffer>;

function registerFonts(dir: string): void {
  for (const [file, family] of [
    ['Roboto-Regular.woff2', 'OgpRobotoRegular'],
    ['Roboto-Medium.woff2', 'OgpRobotoMedium'],
    ['Roboto-Bold.woff2', 'OgpRobotoBold'],
    ['NotoSansJP-Medium.otf', 'OgpNotoMedium'],
    ['NotoSansJP-Bold.otf', 'OgpNotoBold'],
    ['NotoColorEmoji.ttf', 'OgpEmoji'],
  ]) {
    if (!GlobalFonts.registerFromPath(join(dir, file), family)) {
      throw new Error(`フォントを読み込めません: ${file}`);
    }
  }
}

function setFont(ctx: SKRSContext2D, weight: Weight, size: number): void {
  const japanese = weight === 'Bold' ? 'OgpNotoBold' : 'OgpNotoMedium';
  ctx.font = `${size}px OgpRoboto${weight}, ${japanese}, OgpEmoji`;
}

function clipRoundRect(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, radius: number): void {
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

function drawFooter(ctx: SKRSContext2D): void {
  ctx.fillStyle = COLORS.footer;
  ctx.fillRect(0, FOOTER_TOP, WIDTH, FOOTER_HEIGHT);
  const size = 32;
  const baseline = FOOTER_TOP + FOOTER_HEIGHT / 2 + size * 0.36;
  let x = RIGHT;
  ctx.fillStyle = COLORS.text;
  for (const [text, weight] of [[' Developer Hub', 'Regular'], ['Yamanashi', 'Bold']] as const) {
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
  setFont(ctx, 'Bold', isCancelled ? 36 : 44);
  ctx.fillStyle = COLORS.date;
  ctx.fillText(date, x, y + 44);
  x += measure(date) + 14;
  setFont(ctx, 'Medium', isCancelled ? 26 : 30);
  ctx.fillStyle = COLORS.subText;
  ctx.fillText(time, x, y + 44);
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

export function createRenderer(fontsDir: string): Renderer {
  registerFonts(fontsDir);

  return async (event, imageData, logoData) => {
    const image = imageData && await loadImage(imageData);
    const logo = logoData && await loadImage(logoData);
    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const barWidth = WIDTH / COLORS.bars.length;
    COLORS.bars.forEach((color, index) => {
      ctx.fillStyle = color;
      ctx.fillRect(index * barWidth, 0, barWidth, 14);
    });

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
