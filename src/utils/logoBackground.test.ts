import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { LOGO_FALLBACK_BACKGROUND, loadLogoBackground, toProxiedImageUrl, useLogoBackground } from './logoBackground';

// 読み込みに失敗する Image。jsdom は画像を読み込まないので、作られた数と URL だけ記録する。
function stubFailingImage() {
  const sources: string[] = [];
  vi.stubGlobal('Image', class {
    crossOrigin = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(value: string) {
      sources.push(value);
      queueMicrotask(() => this.onerror?.());
    }
  });
  return sources;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadLogoBackground', () => {
  it('プロキシ経由で読み込み、読めなければ白にする', async () => {
    const sources = stubFailingImage();
    const url = 'https://media.connpass.com/thumbs/failing.png';

    await expect(loadLogoBackground(url)).resolves.toBe(LOGO_FALLBACK_BACKGROUND);
    expect(sources).toEqual([toProxiedImageUrl(url)]);
  });

  it('同じロゴは一度しか読み込まない', async () => {
    const sources = stubFailingImage();
    const url = 'https://media.connpass.com/thumbs/once.png';

    await Promise.all([loadLogoBackground(url), loadLogoBackground(url)]);
    await loadLogoBackground(url);
    expect(sources).toHaveLength(1);
  });
});

describe('useLogoBackground', () => {
  it('ロゴが無いときと読み取るまでの間は白を返す', async () => {
    stubFailingImage();
    expect(renderHook(() => useLogoBackground(null)).result.current).toBe(LOGO_FALLBACK_BACKGROUND);

    const { result } = renderHook(() => useLogoBackground('https://media.connpass.com/thumbs/hook.png'));
    expect(result.current).toBe(LOGO_FALLBACK_BACKGROUND);
    await waitFor(() => expect(result.current).toBe(LOGO_FALLBACK_BACKGROUND));
  });
});
