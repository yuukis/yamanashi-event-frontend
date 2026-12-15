export type BubbleArea = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Bubble = {
  index: number;
  x: number;
  y: number;
  r: number;
};

type BubbleOptions = {
  padding?: number;
  maxRadius?: number;
  gap?: number;
};

const INITIAL_UNIT_GAP = 0.2;
const SPIRAL_STEP = 0.05;
const SPIRAL_GROWTH = 0.04;
const MAX_SPIRAL_STEPS = 200000;

function overlaps(x: number, y: number, r: number, placed: Bubble[], unitGap: number): boolean {
  return placed.some((bubble) => Math.hypot(bubble.x - x, bubble.y - y) < bubble.r + r + unitGap);
}

export function layoutBubbles(counts: number[], area: BubbleArea, options: BubbleOptions = {}): Bubble[] {
  if (counts.length === 0) {
    return [];
  }
  const { gap = 18 } = options;
  const first = packBubbles(counts, area, options, INITIAL_UNIT_GAP);
  return packBubbles(counts, area, options, gap / first.scale).bubbles;
}

function packBubbles(counts: number[], area: BubbleArea, options: BubbleOptions, unitGap: number) {
  const { padding = 16, maxRadius = 220 } = options;
  const aspect = area.height / area.width;
  const order = counts
    .map((count, index) => ({ index, r: Math.sqrt(Math.max(count, 1)) }))
    .sort((a, b) => b.r - a.r || a.index - b.index);

  const placed: Bubble[] = [];
  for (const { index, r } of order) {
    if (placed.length === 0) {
      placed.push({ index, x: 0, y: 0, r });
      continue;
    }
    for (let step = 0; step < MAX_SPIRAL_STEPS; step++) {
      const t = step * SPIRAL_STEP;
      const distance = SPIRAL_GROWTH * t;
      const x = distance * Math.cos(t);
      const y = distance * Math.sin(t) * aspect;
      if (!overlaps(x, y, r, placed, unitGap)) {
        placed.push({ index, x, y, r });
        break;
      }
    }
  }

  const minX = Math.min(...placed.map((b) => b.x - b.r));
  const maxX = Math.max(...placed.map((b) => b.x + b.r));
  const minY = Math.min(...placed.map((b) => b.y - b.r));
  const maxY = Math.max(...placed.map((b) => b.y + b.r));
  const largestRadius = Math.max(...placed.map((b) => b.r));
  const scale = Math.min(
    (area.width - padding * 2) / (maxX - minX),
    (area.height - padding * 2) / (maxY - minY),
    maxRadius / largestRadius,
  );
  const offsetX = area.x + area.width / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = area.y + area.height / 2 - ((minY + maxY) / 2) * scale;

  const bubbles = placed
    .map((bubble) => ({
      index: bubble.index,
      x: offsetX + bubble.x * scale,
      y: offsetY + bubble.y * scale,
      r: bubble.r * scale,
    }))
    .sort((a, b) => a.index - b.index);
  return { bubbles, scale };
}
