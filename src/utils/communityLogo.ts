// コミュニティのロゴ枠(components/CommunityLogo.tsx)の決まり。

import { PREFECTURE_NAME, REGION_NAME } from './site';

// 名前の頭にあると、どのコミュニティでも同じ文字になってしまう語。
// 「山梨Web勉強会」「山梨IT同好会」がどちらも「山」にならないよう、飛ばして頭文字を取る。
// 「山梨県」も同じく飛ばし、続く空白や区切りの記号(・-_ など)も飛ばす。
const SKIPPED_PREFIX = new RegExp(`^(?:${PREFECTURE_NAME}|${REGION_NAME})[\\s・･\\-‐－_＿/／|｜:：.。、,，]*`);

// ロゴが無いときに枠に出す頭文字。サロゲートペアの文字も分けずに返す。
// 飛ばすと何も残らない名前(「山梨」だけ)は、そのまま先頭の文字にする。
export function getGroupInitial(name: string): string {
  const trimmed = name.trim();
  const rest = trimmed.replace(SKIPPED_PREFIX, '');
  return Array.from(rest || trimmed)[0] ?? '?';
}

// 枠の一辺(px)から角丸と余白を決める。小さい枠ほど角を小さく、大きい枠は余白も広く。
export function getLogoRadius(sizePx: number): 'md' | 'lg' | 'xl' {
  if (sizePx <= 28) {
    return 'md';
  }
  return sizePx <= 48 ? 'lg' : 'xl';
}

export function getLogoPadding(sizePx: number): '0.5' | '1' {
  return sizePx <= 48 ? '0.5' : '1';
}

// 頭文字は枠の4割ほどの大きさにする
export function getInitialFontSize(sizePx: number): string {
  return `${Math.round(sizePx * 0.42)}px`;
}
