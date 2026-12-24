// 画像の縦横を、展開せずに先頭の情報から読む。分からない形式は null。

export type ImageSize = { width: number; height: number };

export function readImageSize(data: Buffer): ImageSize | null {
  try {
    if (data.readUInt32BE(0) === 0x89504e47) {
      return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
    }
    if (data.toString('latin1', 0, 4) === 'GIF8') {
      return { width: data.readUInt16LE(6), height: data.readUInt16LE(8) };
    }
    if (data.readUInt16BE(0) === 0xffd8) {
      return readJpegSize(data);
    }
    if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
      return readWebpSize(data);
    }
  } catch {
    // 途中で切れている
  }
  return null;
}

function readJpegSize(data: Buffer): ImageSize | null {
  let offset = 2;
  for (;;) {
    if (data.readUInt8(offset) !== 0xff) {
      return null;
    }
    const marker = data.readUInt8(offset + 1);
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // 大きさは SOF0〜SOF15 にある。C4・C8・CC は別の用途
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { width: data.readUInt16BE(offset + 7), height: data.readUInt16BE(offset + 5) };
    }
    offset += 2 + data.readUInt16BE(offset + 2);
  }
}

function readWebpSize(data: Buffer): ImageSize | null {
  switch (data.toString('latin1', 12, 16)) {
    case 'VP8 ':
      return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
    case 'VP8L': {
      const bits = data.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    case 'VP8X':
      return { width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1 };
    default:
      return null;
  }
}
