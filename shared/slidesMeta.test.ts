import { describe, it, expect } from 'vitest';
import { buildSlidesShareUrl, isSlidesPath, SLIDES_META_HEAD_HTML, SLIDES_META_IMAGE } from './slidesMeta';

describe('slides share metadata', () => {
  it('matches the slide mode page only', () => {
    expect(isSlidesPath('/slides')).toBe(true);
    expect(isSlidesPath('/slides/')).toBe(true);
    expect(isSlidesPath('/slides/extra')).toBe(false);
    expect(isSlidesPath('/')).toBe(false);
  });

  it('keeps the filter and display settings in the shared URL, and drops the rest', () => {
    expect(buildSlidesShareUrl('')).toBe('https://hub.yamanashi.dev/slides');
    expect(buildSlidesShareUrl('?group=kainokuni&theme=light&utm_source=x')).toBe(
      'https://hub.yamanashi.dev/slides?group=kainokuni&theme=light',
    );
    expect(buildSlidesShareUrl('?keyword=%E7%94%B2%E5%BA%9C&interval=15')).toBe(
      'https://hub.yamanashi.dev/slides?keyword=%E7%94%B2%E5%BA%9C&interval=15',
    );
  });

  it('uses its own image, a large card, and stays out of search results', () => {
    expect(SLIDES_META_IMAGE).toBe('https://hub.yamanashi.dev/ogp-slides.png');
    expect(SLIDES_META_HEAD_HTML).toContain('summary_large_image');
    expect(SLIDES_META_HEAD_HTML).toContain('<meta name="robots" content="noindex" />');
  });
});
