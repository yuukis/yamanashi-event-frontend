// 自己紹介カードの頭文字のアイコン。プロフィールの画像が無いときに使う(Issue #224)。

// 淡い5色。同じなまえなら同じ色になる
export const AVATAR_BG_TOKENS = [
  'bg.primarySubtle',
  'bg.secondarySubtle',
  'bg.purpleSubtle',
  'bg.yellowSubtle',
  'bg.impactSubtle',
] as const;

// 見た目の1文字(絵文字の途中で切らない)。英字は大文字にそろえる。なまえが無ければ null
export function getAvatarInitial(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return null;
  }
  // tsconfig の lib が ES2020 のため、Intl.Segmenter の型は自前で書く(古いブラウザには無い)
  const Segmenter = (Intl as unknown as { Segmenter?: new (locale: string, options: { granularity: 'grapheme' }) => { segment: (text: string) => Iterable<{ segment: string }> } }).Segmenter;
  const first = Segmenter
    ? Array.from(new Segmenter('ja', { granularity: 'grapheme' }).segment(trimmed))[0]?.segment ?? ''
    : Array.from(trimmed)[0];
  return first.toUpperCase();
}

export function getAvatarBgToken(name: string): (typeof AVATAR_BG_TOKENS)[number] {
  let hash = 0;
  for (const char of name.trim()) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  return AVATAR_BG_TOKENS[hash % AVATAR_BG_TOKENS.length];
}
