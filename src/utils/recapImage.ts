import type { RecapGroupStat, RecapStats } from './recap';
import { layoutBubbles, type Bubble } from './recapBubbles';
import { loadRecapFonts } from './recapFonts';
import { dominantEdgeColor, fitLogoInCircle } from './recapLogo';

export const RECAP_IMAGE_WIDTH = 1080;
export const RECAP_IMAGE_HEIGHT = 1350;
export const IMAGE_PROXY_PATH = '/image-proxy';

const SITE_ICON_PATH = '/icon-512.png';
const BG = '#0b0d1a';
const CORAL = '#ff6e61';
const YELLOW = '#ffd36e';
const GREEN = '#a5de8c';
const SKY = '#4abfe3';
const TEXT = '#f4f5fb';
const MUTED = 'rgba(244, 245, 251, 0.62)';
const FALLBACK_FONTS = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", sans-serif';
const PADDING_X = 80;
const SITE_ICON_SIZE = 104;
const BUBBLE_AREA = { x: 60, y: 350, width: RECAP_IMAGE_WIDTH - 120, height: 610 };
const MAX_BUBBLE_RADIUS = 230;
const MAX_BUBBLES = 20;
const BUBBLE_GAP = 26;
const HEADER_SUBTITLE = '山梨のITコミュニティでの1年';
const NAME_JOINER = 'の、';
const SUBTITLE_SIZE = 40;
const MIN_SUBTITLE_SIZE = 28;
const ELLIPSIS = '…';
const EVENTS_UNIT = '回参加';
const GROUPS_UNIT = 'コミュニティ';
const STYLE_LABEL = '参加スタイル';
const SUMMARY_LABELS = [EVENTS_UNIT, GROUPS_UNIT, STYLE_LABEL];
const EDGE_SAMPLE_SIZE = 24;

export function toProxiedImageUrl(url: string): string {
  return `${IMAGE_PROXY_PATH}?url=${encodeURIComponent(url)}`;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(src);
  if (cached) {
    return cached;
  }
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

const edgeColors = new WeakMap<HTMLImageElement, string>();

function getEdgeColor(image: HTMLImageElement): string {
  const cached = edgeColors.get(image);
  if (cached) {
    return cached;
  }
  let color = '#ffffff';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = EDGE_SAMPLE_SIZE;
    canvas.height = EDGE_SAMPLE_SIZE;
    const sample = canvas.getContext('2d', { willReadFrequently: true });
    if (sample) {
      sample.drawImage(image, 0, 0, EDGE_SAMPLE_SIZE, EDGE_SAMPLE_SIZE);
      color = dominantEdgeColor(sample.getImageData(0, 0, EDGE_SAMPLE_SIZE, EDGE_SAMPLE_SIZE).data, EDGE_SAMPLE_SIZE);
    }
  } catch {
    color = '#ffffff';
  }
  edgeColors.set(image, color);
  return color;
}

export async function loadLogoBackground(url: string): Promise<string> {
  const image = await loadImage(toProxiedImageUrl(url));
  return image ? getEdgeColor(image) : '#ffffff';
}

const fontStacks = new WeakMap<CanvasRenderingContext2D, string>();

function font(ctx: CanvasRenderingContext2D, weight: number, size: number): string {
  return `${weight} ${size}px ${fontStacks.get(ctx) ?? `"Roboto", ${FALLBACK_FONTS}`}`;
}

function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string) {
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value;
  }
}

function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(11, 13, 26, 0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, RECAP_IMAGE_WIDTH, RECAP_IMAGE_HEIGHT);
  ctx.globalAlpha = 1;
}

function drawBackground(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, RECAP_IMAGE_WIDTH, RECAP_IMAGE_HEIGHT);
  drawGlow(ctx, 0, 0, 900, CORAL, 0.5);
  drawGlow(ctx, RECAP_IMAGE_WIDTH, RECAP_IMAGE_HEIGHT, 950, SKY, 0.5);
  drawGlow(ctx, RECAP_IMAGE_WIDTH / 2, BUBBLE_AREA.y + BUBBLE_AREA.height / 2, 480, GREEN, 0.16);
}

function horizontalGradient(ctx: CanvasRenderingContext2D, x: number, width: number, stops: string[]) {
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  stops.forEach((color, index) => gradient.addColorStop(index / (stops.length - 1), color));
  return gradient;
}

function drawSubtitle(ctx: CanvasRenderingContext2D, name: string, y: number) {
  const maxWidth = RECAP_IMAGE_WIDTH - PADDING_X * 2;
  if (!name) {
    ctx.font = font(ctx, 900, SUBTITLE_SIZE);
    ctx.fillStyle = TEXT;
    ctx.fillText(HEADER_SUBTITLE, PADDING_X, y);
    return;
  }

  const rest = `${NAME_JOINER}${HEADER_SUBTITLE}`;
  ctx.font = font(ctx, 900, SUBTITLE_SIZE);
  const fullWidth = ctx.measureText(name + rest).width;
  const size = Math.max(MIN_SUBTITLE_SIZE, Math.min(SUBTITLE_SIZE, (SUBTITLE_SIZE * maxWidth) / fullWidth));
  ctx.font = font(ctx, 900, size);

  const restWidth = ctx.measureText(rest).width;
  let shownName = name;
  const chars = Array.from(name);
  while (chars.length > 1 && ctx.measureText(shownName).width + restWidth > maxWidth) {
    chars.pop();
    shownName = `${chars.join('')}${ELLIPSIS}`;
  }

  const nameWidth = ctx.measureText(shownName).width;
  ctx.fillStyle = YELLOW;
  ctx.fillText(shownName, PADDING_X, y);
  ctx.fillStyle = TEXT;
  ctx.fillText(rest, PADDING_X + nameWidth, y);
}

async function drawHeader(ctx: CanvasRenderingContext2D, year: number, name: string) {
  ctx.font = font(ctx, 500, 26);
  ctx.fillStyle = MUTED;
  setLetterSpacing(ctx, '10px');
  ctx.fillText('YEAR IN REVIEW', PADDING_X, 104);
  setLetterSpacing(ctx, '0px');

  ctx.font = font(ctx, 900, 172);
  const yearText = String(year);
  ctx.fillStyle = horizontalGradient(ctx, PADDING_X, ctx.measureText(yearText).width, [CORAL, YELLOW, GREEN, SKY]);
  ctx.fillText(yearText, PADDING_X - 6, 260);

  drawSubtitle(ctx, name, 320);

  const icon = await loadImage(SITE_ICON_PATH);
  if (icon) {
    ctx.drawImage(icon, RECAP_IMAGE_WIDTH - PADDING_X - SITE_ICON_SIZE, 56, SITE_ICON_SIZE, SITE_ICON_SIZE);
  }
}

type BubbleItem = { group: RecapGroupStat | null; label: string; count: number };

function buildBubbleItems(groups: RecapGroupStat[]): BubbleItem[] {
  if (groups.length <= MAX_BUBBLES) {
    return groups.map((group) => ({ group, label: group.name.slice(0, 1), count: group.count }));
  }
  const visible = groups.slice(0, MAX_BUBBLES - 1);
  return [
    ...visible.map((group) => ({ group, label: group.name.slice(0, 1), count: group.count })),
    { group: null, label: `+${groups.length - visible.length}`, count: 1 },
  ];
}

function drawBubble(ctx: CanvasRenderingContext2D, bubble: Bubble, item: BubbleItem, image: HTMLImageElement | null) {
  const { x, y, r } = bubble;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = r * 0.35;
  ctx.shadowOffsetY = r * 0.08;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = image ? getEdgeColor(image) : item.group ? '#ffffff' : 'rgba(255, 255, 255, 0.12)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (image) {
    const logo = fitLogoInCircle(image.naturalWidth, image.naturalHeight, r);
    ctx.drawImage(image, x - logo.width / 2, y - logo.height / 2, logo.width, logo.height);
  } else {
    ctx.fillStyle = item.group ? '#9aa0b4' : TEXT;
    ctx.font = font(ctx, 700, r * (item.group ? 0.8 : 0.6));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, x, y + r * 0.04);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = Math.max(3, r * 0.05);
  ctx.stroke();

  if (item.group && item.count > 1) {
    const badgeRadius = Math.max(20, r * 0.26);
    const bx = x + r * Math.cos(Math.PI / 4);
    const by = y + r * Math.sin(Math.PI / 4);
    ctx.beginPath();
    ctx.arc(bx, by, badgeRadius, 0, Math.PI * 2);
    ctx.fillStyle = CORAL;
    ctx.fill();
    ctx.lineWidth = Math.max(4, badgeRadius * 0.16);
    ctx.strokeStyle = BG;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(ctx, 900, badgeRadius * 1.05);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(item.count), bx, by + badgeRadius * 0.05);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

async function drawBubbles(ctx: CanvasRenderingContext2D, items: BubbleItem[]) {
  const bubbles = layoutBubbles(items.map((item) => item.count), BUBBLE_AREA, { maxRadius: MAX_BUBBLE_RADIUS, gap: BUBBLE_GAP });
  const images = await Promise.all(items.map((item) => (
    item.group?.imageUrl ? loadImage(toProxiedImageUrl(item.group.imageUrl)) : Promise.resolve(null)
  )));
  [...bubbles]
    .sort((a, b) => a.r - b.r)
    .forEach((bubble) => drawBubble(ctx, bubble, items[bubble.index], images[bubble.index]));
}

function drawStat(ctx: CanvasRenderingContext2D, x: number, y: number, value: number, unit: string, color: string) {
  ctx.font = font(ctx, 900, 110);
  ctx.fillStyle = color;
  ctx.fillText(String(value), x, y);
  const numberWidth = ctx.measureText(String(value)).width;
  ctx.font = font(ctx, 700, 36);
  ctx.fillStyle = TEXT;
  ctx.fillText(unit, x + numberWidth + 14, y);
}

function drawSummary(ctx: CanvasRenderingContext2D, stats: RecapStats) {
  drawStat(ctx, PADDING_X, 1075, stats.eventCount, EVENTS_UNIT, CORAL);
  drawStat(ctx, 560, 1075, stats.groups.length, GROUPS_UNIT, SKY);

  if (stats.style) {
    ctx.font = font(ctx, 700, 28);
    ctx.fillStyle = MUTED;
    const label = STYLE_LABEL;
    ctx.fillText(label, PADDING_X, 1160);
    const nameX = PADDING_X + ctx.measureText(label).width + 24;
    ctx.font = font(ctx, 900, 56);
    ctx.fillStyle = horizontalGradient(ctx, nameX, ctx.measureText(stats.style.name).width, [YELLOW, CORAL]);
    ctx.fillText(stats.style.name, nameX, 1164);
  }

  if (stats.topKeywords.length > 0) {
    const maxWidth = RECAP_IMAGE_WIDTH - PADDING_X * 2;
    ctx.font = font(ctx, 900, 32);
    ctx.fillStyle = YELLOW;
    let line = '';
    for (const keyword of stats.topKeywords.map((value) => `#${value}`)) {
      const candidate = line ? `${line}  ${keyword}` : keyword;
      if (ctx.measureText(candidate).width > maxWidth) {
        break;
      }
      line = candidate;
    }
    ctx.fillText(line, PADDING_X, 1225);
  }
}

function drawFooter(ctx: CanvasRenderingContext2D) {
  ctx.font = font(ctx, 700, 28);
  ctx.fillStyle = TEXT;
  ctx.fillText('Yamanashi Developer Hub', PADDING_X, RECAP_IMAGE_HEIGHT - 60);
  ctx.font = font(ctx, 500, 26);
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'right';
  ctx.fillText('hub.yamanashi.dev', RECAP_IMAGE_WIDTH - PADDING_X, RECAP_IMAGE_HEIGHT - 60);
  ctx.textAlign = 'left';
}

export async function renderRecapImage(year: number, stats: RecapStats, name = ''): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = RECAP_IMAGE_WIDTH;
  canvas.height = RECAP_IMAGE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('canvas is not supported');
  }

  const bubbleItems = buildBubbleItems(stats.groups);
  const japaneseFamily = await loadRecapFonts([
    HEADER_SUBTITLE,
    name ? `${name}${NAME_JOINER}${ELLIPSIS}` : '',
    ...SUMMARY_LABELS,
    stats.style?.name ?? '',
    ...stats.topKeywords.map((keyword) => `#${keyword}`),
    ...bubbleItems.map((item) => item.label),
  ]);
  fontStacks.set(ctx, japaneseFamily ? `"Roboto", "${japaneseFamily}", ${FALLBACK_FONTS}` : `"Roboto", ${FALLBACK_FONTS}`);

  drawBackground(ctx);
  await drawHeader(ctx, year, name);
  if (bubbleItems.length > 0) {
    await drawBubbles(ctx, bubbleItems);
  }
  drawSummary(ctx, stats);
  drawFooter(ctx);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('failed to export image'))), 'image/png');
  });
}
