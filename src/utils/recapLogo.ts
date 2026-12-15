const SQUARE_TOLERANCE = 0.05;
const NON_SQUARE_SCALE = 1.1;

export type LogoSize = { width: number; height: number };

export function fitLogoInCircle(imageWidth: number, imageHeight: number, radius: number): LogoSize {
  const diameter = radius * 2;
  if (imageWidth <= 0 || imageHeight <= 0) {
    return { width: diameter, height: diameter };
  }
  const aspect = imageWidth / imageHeight;
  if (Math.abs(aspect - 1) <= SQUARE_TOLERANCE) {
    return { width: diameter, height: diameter };
  }
  const height = Math.min(diameter / aspect, (diameter / Math.sqrt(1 + aspect * aspect)) * NON_SQUARE_SCALE);
  const width = Math.min(diameter, height * aspect);
  return { width, height: width / aspect };
}

export function dominantEdgeColor(data: ArrayLike<number>, size: number): string {
  const buckets = new Map<number, { count: number; red: number; green: number; blue: number }>();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x !== 0 && y !== 0 && x !== size - 1 && y !== size - 1) {
        continue;
      }
      const i = (y * size + x) * 4;
      const alpha = data[i + 3] / 255;
      const red = data[i] * alpha + 255 * (1 - alpha);
      const green = data[i + 1] * alpha + 255 * (1 - alpha);
      const blue = data[i + 2] * alpha + 255 * (1 - alpha);
      const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
      const bucket = buckets.get(key) ?? { count: 0, red: 0, green: 0, blue: 0 };
      bucket.count++;
      bucket.red += red;
      bucket.green += green;
      bucket.blue += blue;
      buckets.set(key, bucket);
    }
  }
  let best: { count: number; red: number; green: number; blue: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) {
      best = bucket;
    }
  }
  if (!best) {
    return '#ffffff';
  }
  return `rgb(${Math.round(best.red / best.count)}, ${Math.round(best.green / best.count)}, ${Math.round(best.blue / best.count)})`;
}
