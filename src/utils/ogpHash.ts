// 共有カードの画像の版を決めるハッシュ(FNV-1a)。中身が変わったことが分かればよく、推測されても困らない。
// イベント(shared/eventOgp.ts)とコミュニティ(groupOgp.ts)の画像で使う。
export function hashOgpContent(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
