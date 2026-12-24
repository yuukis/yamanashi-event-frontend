import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readImageSize } from './imageSize';

function bytes(length: number, parts: Record<number, number[] | string>): Buffer {
  const data = Buffer.alloc(length);
  for (const [offset, part] of Object.entries(parts)) {
    Buffer.from(typeof part === 'string' ? Buffer.from(part, 'latin1') : part).copy(data, Number(offset));
  }
  return data;
}

describe('readImageSize', () => {
  it('PNG', () => {
    expect(readImageSize(readFileSync('public/icon-192.png'))).toEqual({ width: 192, height: 192 });
  });

  it('GIF', () => {
    expect(readImageSize(bytes(10, { 0: 'GIF89a', 6: [0x2c, 0x01, 0xc8, 0x00] }))).toEqual({ width: 300, height: 200 });
  });

  it('JPEG は、大きさより前にある情報を読み飛ばす', () => {
    const data = bytes(30, { 0: [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc4, 0, 3, 0, 0xff, 0xc2, 0, 17, 8, 0x02, 0x76, 0x04, 0xb0] });
    expect(readImageSize(data)).toEqual({ width: 1200, height: 630 });
  });

  it('WebP', () => {
    expect(readImageSize(bytes(30, { 0: 'RIFF', 8: 'WEBPVP8X', 24: [0xaf, 0x04, 0, 0x75, 0x02, 0] }))).toEqual({ width: 1200, height: 630 });
  });

  it('知らない形式と、途中で切れたものは null', () => {
    expect(readImageSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(readImageSize(Buffer.from([0xff, 0xd8, 0xff]))).toBeNull();
    expect(readImageSize(Buffer.alloc(0))).toBeNull();
  });
});
