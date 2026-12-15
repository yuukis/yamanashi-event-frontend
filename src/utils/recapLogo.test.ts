import { describe, expect, it } from 'vitest';
import { dominantEdgeColor, fitLogoInCircle } from './recapLogo';

function solidImage(size: number, rgba: [number, number, number, number]): number[] {
  return Array.from({ length: size * size }, () => rgba).flat();
}

describe('fitLogoInCircle', () => {
  it('fills the circle with a square logo', () => {
    expect(fitLogoInCircle(400, 400, 100)).toEqual({ width: 200, height: 200 });
    expect(fitLogoInCircle(1280, 1250, 100)).toEqual({ width: 200, height: 200 });
  });

  it('keeps the aspect ratio of a wide logo', () => {
    const size = fitLogoInCircle(1280, 720, 100);
    expect(size.width / size.height).toBeCloseTo(1280 / 720);
    expect(size.width).toBeLessThanOrEqual(200);
  });

  it('keeps the aspect ratio of a tall logo', () => {
    const size = fitLogoInCircle(300, 600, 100);
    expect(size.width / size.height).toBeCloseTo(0.5);
    expect(size.height).toBeLessThanOrEqual(200);
  });

  it('never exceeds the diameter for a very wide logo', () => {
    const size = fitLogoInCircle(600, 200, 100);
    expect(size.width).toBeLessThanOrEqual(200);
    expect(size.width / size.height).toBeCloseTo(3);
  });

  it('falls back to the full circle for an unknown size', () => {
    expect(fitLogoInCircle(0, 0, 50)).toEqual({ width: 100, height: 100 });
  });
});

describe('dominantEdgeColor', () => {
  it('returns the background color of a solid logo', () => {
    expect(dominantEdgeColor(solidImage(4, [11, 13, 26, 255]), 4)).toBe('rgb(11, 13, 26)');
  });

  it('treats transparent edges as white', () => {
    expect(dominantEdgeColor(solidImage(4, [0, 0, 0, 0]), 4)).toBe('rgb(255, 255, 255)');
  });

  it('picks the most common edge color over a few colored pixels', () => {
    const data = solidImage(5, [0, 0, 0, 255]);
    data.splice(0, 8, 255, 200, 0, 255, 255, 200, 0, 255);
    expect(dominantEdgeColor(data, 5)).toBe('rgb(0, 0, 0)');
  });

  it('ignores the inner pixels', () => {
    const data = solidImage(3, [255, 0, 0, 255]);
    data.splice(4 * 4, 4, 0, 0, 255, 255);
    expect(dominantEdgeColor(data, 3)).toBe('rgb(255, 0, 0)');
  });
});
