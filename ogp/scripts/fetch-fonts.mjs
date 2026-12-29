// 画像に使うフォントを取得する。中身が想定と違えば止まる。
// 使い方: node fetch-fonts.mjs <保存先>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const NOTO_CJK = 'https://raw.githubusercontent.com/notofonts/noto-cjk/f8d157532fbfaeda587e826d4cd5b21a49186f7c/Sans/SubsetOTF/JP';
const GOOGLE_FONTS = 'https://raw.githubusercontent.com/google/fonts/beac00e60be3fc036dcac3f79923dc9445c14547/ofl';
const ROBOTO = 'https://cdn.jsdelivr.net/npm/@fontsource/roboto@5.3.1/files';
const NUNITO = 'https://cdn.jsdelivr.net/npm/@fontsource/nunito@5.2.7/files';

const FONTS = [
  ['NotoSansJP-Medium.otf', `${NOTO_CJK}/NotoSansJP-Medium.otf`, 'f396a3b57256e4515be9cb41f7aac54766d654890082a9f1b5c2451b5c093d8a'],
  ['NotoSansJP-Bold.otf', `${NOTO_CJK}/NotoSansJP-Bold.otf`, '1b0edfb500b73a4fa8a4fcaae1bbbd403994e08e73e3e0da37e70d3853f42c5f'],
  ['NotoColorEmoji.ttf', `${GOOGLE_FONTS}/notocoloremoji/NotoColorEmoji-Regular.ttf`, '4d82a18d8d95f60ba883ce242bbadbf84a576e987745dd7ba38d71c67cff2d73'],
  ['Roboto-Regular.woff2', `${ROBOTO}/roboto-latin-400-normal.woff2`, '425c0713a8176f92273d378599c7eac57de7fafabd4bd0ed457b70eb8f80d371'],
  ['Roboto-Medium.woff2', `${ROBOTO}/roboto-latin-500-normal.woff2`, '5bcc3aa180e7f26f643cd5b2621cd7c2de193d0661d913a94afd3d4881a7a34b'],
  ['Roboto-Bold.woff2', `${ROBOTO}/roboto-latin-700-normal.woff2`, 'b9d66d1708156f765ada51939bc24ed259dafa69eb631b36e443680fe9e15879'],
  // コミュニティのロゴが無いときの頭文字。サイトと同じく英数字は Nunito、日本語は Zen Maru Gothic
  ['Nunito-ExtraBold.woff2', `${NUNITO}/nunito-latin-800-normal.woff2`, '2363d3ed037283ebb961e8c4b4917e40a8bc8853cf9965cf1ea7b4daa1df630a'],
  ['ZenMaruGothic-Bold.ttf', `${GOOGLE_FONTS}/zenmarugothic/ZenMaruGothic-Bold.ttf`, 'fe24426b9c8b5523a0146a8235c8674eccf0493af354a53ec895c3596d9eb745'],
];

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

const dir = process.argv[2];
if (!dir) {
  throw new Error('保存先を指定してください');
}
mkdirSync(dir, { recursive: true });

await Promise.all(FONTS.map(async ([name, url, expected]) => {
  const path = join(dir, name);
  if (existsSync(path) && sha256(readFileSync(path)) === expected) {
    return;
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`${name}: 取得できませんでした (${res.status})`);
  }
  const data = Buffer.from(await res.arrayBuffer());
  if (sha256(data) !== expected) {
    throw new Error(`${name}: 中身が想定と違います`);
  }
  writeFileSync(path, data);
  console.log(`${name} を保存しました`);
}));
