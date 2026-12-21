import type { ColorModeProviderProps } from '@chakra-ui/react';

// 埋め込みウィジェットと年まとめ(recap)は、埋め込み先や保存する画像の
// 見た目を変えないようライト表示に固定する。サイト内の移動はすべて
// ページの読み込みし直しなので、起動時のパスだけで決めてよい。
// index.html の描画前スクリプトも同じ判定をしているので、変えるときは合わせること。
export function isLightOnlyPath(pathname: string): boolean {
  return /^\/(widget|recap)(\/|$)/.test(pathname);
}

// スライドモードはプロジェクターで投影するため、端末の設定によらず表示を固定する。
// 既定はダークで、?theme=light のときだけライト(src/utils/slides.ts の parseSlideTheme と同じ判定)。
export function isSlidesPath(pathname: string): boolean {
  return /^\/slides(\/|$)/.test(pathname);
}

export type FixedColorMode = 'light' | 'dark';

export function getFixedColorMode(pathname: string, search: string = ''): FixedColorMode | null {
  if (isLightOnlyPath(pathname)) {
    return 'light';
  }
  if (isSlidesPath(pathname)) {
    return new URLSearchParams(search).get('theme') === 'light' ? 'light' : 'dark';
  }
  return null;
}

export const fixedColorMode = typeof window !== 'undefined'
  ? getFixedColorMode(window.location.pathname, window.location.search)
  : null;

// 色モードは端末の設定(prefers-color-scheme)にだけ合わせ、保存はしない。
// Chakra 標準の localStorage 保存のままだと、以前に保存された "light" が
// 端末の設定より優先されてしまう。
export const colorModeManager: NonNullable<ColorModeProviderProps['colorModeManager']> = {
  type: 'localStorage',
  ssr: false,
  get: () => fixedColorMode ?? undefined,
  set: () => {},
};
