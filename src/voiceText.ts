// サイトが訪問者に話しかける部分(サイトが書いた見出し・案内文・空のときの一言)に渡す props。
// イベント名やコミュニティ名など主催者が書いた文字と、ロゴには使わない。
// textStyle にすると Heading の fontFamily に負けるため、props として直接渡す。

// 案内文・空のときの一言など、本文の大きさの文字に使う。
export const VOICE_TEXT_PROPS = {
  fontFamily: 'voice',
} as const;

// 見出しに使う。Zen Maru Gothic のかなは字間が広く見え、Google Fonts 版は palt が効かないので、
// 字間を詰めて補う。小さい文字に使うと英字がくっつくので、見出しだけにする。
// 英数字は Nunito にする(theme.tsx の voiceHeading)。案内文に使わないのは、本文の太さの Nunito を読み込んでいないため。
export const VOICE_HEADING_PROPS = {
  fontFamily: 'voiceHeading',
  letterSpacing: '-0.05em',
} as const;
