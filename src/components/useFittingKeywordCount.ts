import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import { countFittingKeywords } from '../utils/keywordFit';

// スマホのカードで、キーワードを文字の途中で切らずに1行へ並べられる個数を測る。
// rowRef はキーワードと「+N」を並べる欄(中身によらず、空いている幅いっぱいに広がるもの)、
// measureRef は候補のキーワード([data-keyword])と「+N」([data-more])を
// 見えないまま全部並べた入れ物。幅が変わるたびに測り直す。
// 測らないとき(PC、全部開いたとき)は null を返す。
export function useFittingKeywordCount({
  enabled,
  candidates,
  total,
  rowRef,
  measureRef,
}: {
  enabled: boolean;
  candidates: string[];
  total: number;
  rowRef: RefObject<HTMLElement>;
  measureRef: RefObject<HTMLElement>;
}): number | null {
  const [count, setCount] = useState<number | null>(null);
  const candidatesKey = candidates.join('\u0000');

  useLayoutEffect(() => {
    const row = rowRef.current;
    const measure = measureRef.current;
    if (!enabled || !row || !measure) {
      setCount(null);
      return;
    }
    const update = () => {
      const widths = Array.from(measure.querySelectorAll<HTMLElement>('[data-keyword]'))
        .map((el) => el.getBoundingClientRect().width);
      const moreWidth = measure.querySelector<HTMLElement>('[data-more]')?.getBoundingClientRect().width ?? 0;
      const gap = parseFloat(getComputedStyle(measure).columnGap) || 0;
      setCount(countFittingKeywords({ widths, total, available: row.clientWidth, gap, moreWidth }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    // 丸ゴシックなどの読み込みでキーワードの幅が変わるので、読み終えたら測り直す
    let isActive = true;
    document.fonts?.ready.then(() => {
      if (isActive) {
        update();
      }
    });
    return () => {
      isActive = false;
      observer.disconnect();
    };
  }, [enabled, candidatesKey, total, rowRef, measureRef]);

  return count;
}
