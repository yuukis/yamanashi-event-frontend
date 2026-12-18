import type { ColorModeProviderProps } from '@chakra-ui/react';

// 埋め込みウィジェットと年まとめ(recap)は、埋め込み先や保存する画像の
// 見た目を変えないようライト表示に固定する。サイト内の移動はすべて
// ページの読み込みし直しなので、起動時のパスだけで決めてよい。
// index.html の描画前スクリプトも同じ判定をしているので、変えるときは合わせること。
export function isLightOnlyPath(pathname: string): boolean {
  return /^\/(widget|recap)(\/|$)/.test(pathname);
}

export const isLightOnlyPage = typeof window !== 'undefined' && isLightOnlyPath(window.location.pathname);

// 色モードは端末の設定(prefers-color-scheme)にだけ合わせ、保存はしない。
// Chakra 標準の localStorage 保存のままだと、以前に保存された "light" が
// 端末の設定より優先されてしまう。
export const colorModeManager: NonNullable<ColorModeProviderProps['colorModeManager']> = {
  type: 'localStorage',
  ssr: false,
  get: () => (isLightOnlyPage ? 'light' : undefined),
  set: () => {},
};
