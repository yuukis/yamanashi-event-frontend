import { useEffect } from 'react';

// 検索エンジンに載せないページで使う。本番では存在しない URL にも 200 で index.html が返るため、
// 404 のページでも必要になる。
export function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}
