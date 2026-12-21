type PositionDotsProps = {
  // 1 から数えた現在位置
  position: number;
  total: number;
  // 読み上げ用の単位(「5件中1件目」の「件」)
  unit: string;
};

// 全体のうち何番目かを点で示す。「1 / 5」のように書くと、日付(1月5日)に見えるため。
// 1 つしかないときは、位置を示す意味がないので出さない。
export function PositionDots({ position, total, unit }: PositionDotsProps) {
  if (total <= 1) {
    return null;
  }
  return (
    <span className={'slides-dots'} role={'img'} aria-label={`${total}${unit}中${position}${unit}目`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i + 1 === position ? 'is-current' : undefined} />
      ))}
    </span>
  );
}
