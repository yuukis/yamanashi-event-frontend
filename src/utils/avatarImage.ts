// 自己紹介カードのアイコンの画像(Issue #224)。作る人が選んだ画像を端末の中で正方形に切り抜いて縮め、
// WebP(使えなければ JPEG)に描き直す。描き直すので、写真に付いた撮影場所などの情報(Exif)は残らない。
// 画像は data: URL のままカードの中身に入れて sync-backend に送る(置き続ける場所は持たない)。

export const AVATAR_SIZE_PX = 96;
// data: URL の長さの上限。sync-backend の確かめと合わせる(中身はおよそ 12KB まで)
export const MAX_AVATAR_DATA_URL_LENGTH = 16 * 1024;
const QUALITIES = [0.82, 0.7, 0.55, 0.4];

const DATA_URL_PATTERN = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

// 先頭のバイトで、本当に WebP・JPEG かを確かめる。SVG などスクリプトを含められる形は受け付けない
function hasImageSignature(type: string, base64: string): boolean {
  let head: string;
  try {
    head = atob(base64.slice(0, 16));
  } catch {
    return false;
  }
  const bytes = Array.from(head, (char) => char.charCodeAt(0));
  if (type === 'jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  return head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP';
}

export function isValidAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_AVATAR_DATA_URL_LENGTH) {
    return false;
  }
  const match = value.match(DATA_URL_PATTERN);
  return match !== null && hasImageSignature(match[1], match[2]);
}

// 真ん中を正方形に切り抜く範囲
export function getCenterSquare(width: number, height: number): { x: number; y: number; size: number } {
  const size = Math.min(width, height);
  return { x: (width - size) / 2, y: (height - size) / 2, size };
}

export class AvatarImageError extends Error {}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  // スマホの写真の向き(Exif の回転)に合わせて読む
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // HEIC など、読めない形は下の <img> で試す
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => undefined };
  } catch {
    throw new AvatarImageError('decode');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 選んだ画像から、カードに入れる data: URL を作る。読めない画像や、小さくしきれないときは AvatarImageError
export async function createAvatarDataUrl(file: Blob): Promise<string> {
  const { source, width, height, close } = await decode(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE_PX;
    canvas.height = AVATAR_SIZE_PX;
    const context = canvas.getContext('2d');
    if (!context || width === 0 || height === 0) {
      throw new AvatarImageError('canvas');
    }
    const { x, y, size } = getCenterSquare(width, height);
    // 透明な PNG は、JPEG に描き直したときに黒くならないよう白を敷く
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, x, y, size, size, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
    for (const quality of QUALITIES) {
      // WebP で書き出せないブラウザ(古い Safari)は PNG を返すので、そのときは JPEG にする
      const webp = canvas.toDataURL('image/webp', quality);
      const dataUrl = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
      if (isValidAvatarDataUrl(dataUrl)) {
        return dataUrl;
      }
    }
    throw new AvatarImageError('too-large');
  } finally {
    close();
  }
}
