import { SYNC_ORIGIN } from './site';

// sync-backend の通信先。開発サーバーでだけ、VITE_SYNC_ORIGIN で手元の sync-backend(wrangler dev)に
// 向けられる。本番のビルドとテスト(MODE は test)では site.config.ts の値だけを使う。
// site.ts は Pages Functions と OGP 画像サーバーからも読むので、import.meta.env はここ(画面だけが読む)で扱う
export const SYNC_API_ORIGIN: string | null = (import.meta.env.MODE === 'development' && import.meta.env.VITE_SYNC_ORIGIN) || SYNC_ORIGIN;
