import { useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

// 絞り込みの URL を、呼んだ時点の最新の URL をもとに書き換える。
// 絞り込み中のバッジは押してから少し後に解除するので、押したときの URL から
// 作ると、続けて2つ解除したときに先に解除した条件が戻ってしまう。
// react-router の setSearchParams に関数を渡しても、渡される値は setSearchParams を
// 作ったときの URL なので、最新の URL は ref で持つ。
export function useFilterSearchParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const latestSearchParamsRef = useRef(searchParams);
  latestSearchParamsRef.current = searchParams;

  const updateFilterParams = (update: (current: URLSearchParams) => URLSearchParams) => {
    window.dispatchEvent(new Event('site-header-hold'));
    const next = update(latestSearchParamsRef.current);
    // 画面の更新を待たずに続けて呼ばれても、いま書いた URL をもとにする
    latestSearchParamsRef.current = next;
    setSearchParams(next, { replace: true });
  };

  return [searchParams, setSearchParams, updateFilterParams] as const;
}
