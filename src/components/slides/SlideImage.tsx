import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

type SlideImageProps = {
  // 表示を試す順の URL。読み込みに失敗したら次へ進む。
  candidates: string[];
  className?: string;
  // 画像を置く枠。表示できる画像があるときだけ呼ぶ。
  frame?: (img: ReactElement) => ReactNode;
  // どの画像も表示できないときに出すもの(既定は何も出さない)
  fallback?: ReactNode;
};

// candidates が変わるときは key を変えて作り直すこと(失敗した位置を持ち越さないため)。
// タイトルなどは文字で出しているので、画像は飾りとして扱う(alt は空)。
export function SlideImage({ candidates, className, frame = (img) => img, fallback = null }: SlideImageProps) {
  const [index, setIndex] = useState(0);
  const src = candidates[index];
  if (!src) {
    return <>{fallback}</>;
  }
  return (
    <>
      {frame(
        <img
          key={src}
          src={src}
          alt={''}
          className={className}
          onError={() => setIndex((current) => current + 1)}
        />,
      )}
    </>
  );
}
