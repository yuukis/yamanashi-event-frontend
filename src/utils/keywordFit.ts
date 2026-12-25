// スマホのカードでキーワードを1行に並べるとき、文字の途中で切らずに丸ごと入るのが何個かを求める。
// 入りきらなかった分は「+N」の札にまとめるので、まだ残りがあるあいだは札の幅も取っておく。
export function countFittingKeywords({
  widths,
  total,
  available,
  gap,
  moreWidth,
}: {
  // 出す候補のキーワード(先頭から)の幅
  widths: number[];
  // キーワードの全件数(候補より多ければ、そのぶんは必ず「+N」に入る)
  total: number;
  // キーワードと「+N」を並べられる幅
  available: number;
  // キーワードどうし、キーワードと「+N」の間の幅
  gap: number;
  moreWidth: number;
}): number {
  // まだ描かれていない(幅が測れない)ときは減らさない
  if (available <= 0) {
    return widths.length;
  }
  let used = 0;
  let count = 0;
  for (const width of widths) {
    const next = used + (count > 0 ? gap : 0) + width;
    const rest = total - (count + 1);
    const needed = rest > 0 ? next + gap + moreWidth : next;
    if (needed > available) {
      break;
    }
    used = next;
    count += 1;
  }
  return count;
}
