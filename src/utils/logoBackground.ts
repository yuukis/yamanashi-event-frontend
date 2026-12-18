import { useEffect, useState } from 'react';
import { dominantEdgeColor } from './recapLogo';

// コミュニティのロゴの外周の色を読み取り、ロゴを収める枠をその色で塗り伸ばす。
// canvas で画素を読むには CORS が要るので、/image-proxy(functions/image-proxy.ts)
// を通して読み込む。開発サーバーでは vite.config.ts の中継が代わりに応える。
// 読み込めない画像では白にする。

// 中継の決まりは shared/imageProxy.ts。アプリ側はこのパスだけ使う
// (tsconfig の参照の都合で、アプリから shared/ は読み込まない)。
export const IMAGE_PROXY_PATH = '/image-proxy';
export const LOGO_FALLBACK_BACKGROUND = '#ffffff';

const EDGE_SAMPLE_SIZE = 24;

export function toProxiedImageUrl(url: string): string {
  return `${IMAGE_PROXY_PATH}?url=${encodeURIComponent(url)}`;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(src);
  if (cached) {
    return cached;
  }
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

const edgeColors = new WeakMap<HTMLImageElement, string>();

export function getEdgeColor(image: HTMLImageElement): string {
  const cached = edgeColors.get(image);
  if (cached) {
    return cached;
  }
  let color = LOGO_FALLBACK_BACKGROUND;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = EDGE_SAMPLE_SIZE;
    canvas.height = EDGE_SAMPLE_SIZE;
    const sample = canvas.getContext('2d', { willReadFrequently: true });
    if (sample) {
      sample.drawImage(image, 0, 0, EDGE_SAMPLE_SIZE, EDGE_SAMPLE_SIZE);
      color = dominantEdgeColor(sample.getImageData(0, 0, EDGE_SAMPLE_SIZE, EDGE_SAMPLE_SIZE).data, EDGE_SAMPLE_SIZE);
    }
  } catch {
    color = LOGO_FALLBACK_BACKGROUND;
  }
  edgeColors.set(image, color);
  return color;
}

// 一覧では同じロゴが何枚ものカードに出るので、読み取った色は URL ごとに覚えておき、
// 2枚目以降のカードは最初の描画から塗った状態で出す。
const backgroundsByUrl = new Map<string, string>();

export async function loadLogoBackground(url: string): Promise<string> {
  const known = backgroundsByUrl.get(url);
  if (known) {
    return known;
  }
  const image = await loadImage(toProxiedImageUrl(url));
  const color = image ? getEdgeColor(image) : LOGO_FALLBACK_BACKGROUND;
  backgroundsByUrl.set(url, color);
  return color;
}

// ロゴの枠に塗る色。読み取るまでの間も白を返す(ロゴは白地に載せる前提で
// 作られていることが多く、透過ロゴもダークモードで読めるようにするため)。
export function useLogoBackground(url: string | null | undefined): string {
  const [loaded, setLoaded] = useState<{ url: string; color: string } | null>(null);

  useEffect(() => {
    if (!url || backgroundsByUrl.has(url)) {
      return;
    }
    let active = true;
    loadLogoBackground(url).then((color) => {
      if (active) {
        setLoaded({ url, color });
      }
    });
    return () => {
      active = false;
    };
  }, [url]);

  if (!url) {
    return LOGO_FALLBACK_BACKGROUND;
  }
  return backgroundsByUrl.get(url) ?? (loaded?.url === url ? loaded.color : LOGO_FALLBACK_BACKGROUND);
}
