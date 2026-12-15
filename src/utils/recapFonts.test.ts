import { describe, it, expect } from 'vitest';
import { collectFontText, groupFontFacesByUrl, parseGoogleFontsCss } from './recapFonts';

const CSS = `
@font-face {
  font-family: 'Noto Sans JP';
  font-style: normal;
  font-weight: 500;
  font-display: block;
  src: url(https://fonts.gstatic.com/l/font?kit=abc&v=1) format('woff2');
}
@font-face {
  font-family: 'Noto Sans JP';
  font-style: normal;
  font-weight: 900;
  font-display: block;
  src: url(https://fonts.gstatic.com/l/font?kit=abc&v=1) format('woff2');
}
@font-face {
  font-family: 'Noto Sans JP';
  font-style: normal;
  font-weight: 700;
  font-display: block;
  src: url('https://fonts.gstatic.com/l/font?kit=def&v=1') format('woff2');
}
`;

describe('parseGoogleFontsCss', () => {
  it('extracts the url and weight of each font face', () => {
    expect(parseGoogleFontsCss(CSS)).toEqual([
      { url: 'https://fonts.gstatic.com/l/font?kit=abc&v=1', weight: 500 },
      { url: 'https://fonts.gstatic.com/l/font?kit=abc&v=1', weight: 900 },
      { url: 'https://fonts.gstatic.com/l/font?kit=def&v=1', weight: 700 },
    ]);
  });

  it('returns an empty list for css without font faces', () => {
    expect(parseGoogleFontsCss('')).toEqual([]);
  });
});

describe('groupFontFacesByUrl', () => {
  it('merges weights that share a variable font file into a range', () => {
    expect(groupFontFacesByUrl(parseGoogleFontsCss(CSS))).toEqual([
      { url: 'https://fonts.gstatic.com/l/font?kit=abc&v=1', weight: '500 900' },
      { url: 'https://fonts.gstatic.com/l/font?kit=def&v=1', weight: '700' },
    ]);
  });
});

describe('collectFontText', () => {
  it('returns each visible character once', () => {
    expect(collectFontText(['山梨の山', ' #AI ', '梨'])).toBe([...new Set('山梨の#AI')].sort().join(''));
  });
});
