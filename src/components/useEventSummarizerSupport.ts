import { useEffect, useState } from 'react';
import { useMediaQuery } from '@chakra-ui/react';
import { isEventDescriptionSummarizerAvailable } from '../utils/summarizer';

// 要約が使える環境(PC 幅かつブラウザに Summarizer API がある)かどうか。
// 詳細パネルに「AIで要約」を出すかの判定に使う。
export function useEventSummarizerSupport(enabled?: boolean): boolean {
  const [isDesktopScreenSize] = useMediaQuery('(min-width: 768px)');
  const [canUseSummarizer, setCanUseSummarizer] = useState(false);

  useEffect(() => {
    if (!enabled || !isDesktopScreenSize) {
      setCanUseSummarizer(false);
      return;
    }

    let isMounted = true;
    isEventDescriptionSummarizerAvailable().then((isAvailable) => {
      if (isMounted) {
        setCanUseSummarizer(isAvailable);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [enabled, isDesktopScreenSize]);

  return canUseSummarizer;
}
