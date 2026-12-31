import { describe, it, expect } from 'vitest';
import { MAX_AVATAR_DATA_URL_LENGTH, getCenterSquare, isValidAvatarDataUrl } from './avatarImage';

const toBase64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
const JPEG = `data:image/jpeg;base64,${toBase64([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1])}`;
const WEBP = `data:image/webp;base64,${toBase64([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0x24, 0, 0, 0], [...'WEBPVP8 '].map((c) => c.charCodeAt(0))))}`;

describe('isValidAvatarDataUrl', () => {
  it('accepts JPEG and WebP data URLs whose bytes match the type', () => {
    expect(isValidAvatarDataUrl(JPEG)).toBe(true);
    expect(isValidAvatarDataUrl(WEBP)).toBe(true);
  });

  it('rejects other types, mismatched bytes and oversized data', () => {
    expect(isValidAvatarDataUrl(`data:image/svg+xml;base64,${btoa('<svg><script>alert(1)</script></svg>')}`)).toBe(false);
    expect(isValidAvatarDataUrl(`data:image/png;base64,${toBase64([0x89, 0x50, 0x4e, 0x47])}`)).toBe(false);
    expect(isValidAvatarDataUrl(JPEG.replace('jpeg', 'webp'))).toBe(false);
    expect(isValidAvatarDataUrl(`data:image/jpeg;base64,${btoa('<html>')}`)).toBe(false);
    expect(isValidAvatarDataUrl(JPEG + 'A'.repeat(MAX_AVATAR_DATA_URL_LENGTH))).toBe(false);
    expect(isValidAvatarDataUrl('https://example.com/a.jpg')).toBe(false);
    expect(isValidAvatarDataUrl(null)).toBe(false);
  });
});

describe('getCenterSquare', () => {
  it('crops the middle square', () => {
    expect(getCenterSquare(400, 300)).toEqual({ x: 50, y: 0, size: 300 });
    expect(getCenterSquare(300, 500)).toEqual({ x: 0, y: 100, size: 300 });
  });
});
