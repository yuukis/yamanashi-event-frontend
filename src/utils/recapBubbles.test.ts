import { describe, it, expect } from 'vitest';
import { layoutBubbles } from './recapBubbles';

const AREA = { x: 60, y: 300, width: 960, height: 640 };

function expectInsideArea(bubbles: ReturnType<typeof layoutBubbles>) {
  for (const bubble of bubbles) {
    expect(bubble.x - bubble.r).toBeGreaterThanOrEqual(AREA.x - 0.01);
    expect(bubble.x + bubble.r).toBeLessThanOrEqual(AREA.x + AREA.width + 0.01);
    expect(bubble.y - bubble.r).toBeGreaterThanOrEqual(AREA.y - 0.01);
    expect(bubble.y + bubble.r).toBeLessThanOrEqual(AREA.y + AREA.height + 0.01);
  }
}

function expectNoOverlap(bubbles: ReturnType<typeof layoutBubbles>, minGap = 0) {
  for (let i = 0; i < bubbles.length; i++) {
    for (let j = i + 1; j < bubbles.length; j++) {
      const a = bubbles[i];
      const b = bubbles[j];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r + minGap);
    }
  }
}

describe('layoutBubbles', () => {
  it('returns an empty list for no counts', () => {
    expect(layoutBubbles([], AREA)).toEqual([]);
  });

  it('centers a single bubble and caps its radius', () => {
    const [bubble] = layoutBubbles([5], AREA, { maxRadius: 200 });

    expect(bubble.r).toBe(200);
    expect(bubble.x).toBeCloseTo(AREA.x + AREA.width / 2);
    expect(bubble.y).toBeCloseTo(AREA.y + AREA.height / 2);
  });

  it('keeps the input order and gives more visits a larger bubble', () => {
    const bubbles = layoutBubbles([1, 4, 2], AREA);

    expect(bubbles.map((bubble) => bubble.index)).toEqual([0, 1, 2]);
    expect(bubbles[1].r).toBeGreaterThan(bubbles[2].r);
    expect(bubbles[2].r).toBeGreaterThan(bubbles[0].r);
  });

  it('places many bubbles inside the area without overlapping', () => {
    const counts = [6, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    const bubbles = layoutBubbles(counts, AREA);

    expect(bubbles).toHaveLength(counts.length);
    expectInsideArea(bubbles);
    expectNoOverlap(bubbles);
  });

  it('keeps roughly the requested gap between bubbles after scaling', () => {
    const counts = [6, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];

    expectNoOverlap(layoutBubbles(counts, AREA, { gap: 20 }), 14);
    expectNoOverlap(layoutBubbles([3, 1, 1], AREA, { gap: 20 }), 14);
  });
});
