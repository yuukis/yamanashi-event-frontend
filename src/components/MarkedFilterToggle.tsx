import { useEffect, useState } from 'react';
import { Box, Button, Tooltip } from '@chakra-ui/react';
import { Star, StarFill } from '@chakra-icons/bootstrap';
import { REDUCED_MOTION, markAppear, markBump } from '../utils/animations';
import { EVENT_MARKED_EVENT, wasEventMarkedJustNow } from '../utils/markFeedback';

type MarkedFilterToggleProps = {
  isActive: boolean;
  // 今の条件(コミュニティ・キーワード・エリア)の中で、星を付けたイベントの数
  count: number;
  onToggle: () => void;
};

// 見出しバーの絞り込みの隣に置く、星を付けたイベントだけを表示するスイッチ。
// コミュニティ・キーワード・エリアとは別枠で、それらと重ねて使える。
// 付いているときは、カードの星と同じ黄色にする。
export function MarkedFilterToggle({ isActive, count, onToggle }: MarkedFilterToggleProps) {
  // カードや詳細パネルで星を付けると、ここも一緒に弾んで「ここに集まった」と分かるようにする
  const [bumpCount, setBumpCount] = useState(0);
  useEffect(() => {
    const handleMarked = () => setBumpCount((value) => value + 1);
    window.addEventListener(EVENT_MARKED_EVENT, handleMarked);
    return () => window.removeEventListener(EVENT_MARKED_EVENT, handleMarked);
  }, []);
  // 最初の星を付けた直後に現れたときは、ピルごと弾ませて現れる(ページを開いたときからあるなら動かさない)
  const [isAppearing] = useState(wasEventMarkedJustNow);
  const label = isActive ? '星を付けたイベントだけの表示をやめる' : '星を付けたイベントだけ表示';
  return (
    <Tooltip label={label} hasArrow fontSize={'xs'} openDelay={300}>
      <Button size={'sm'}
              borderRadius={'full'}
              variant={isActive ? 'solid' : 'outline'}
              colorScheme={isActive ? 'yellow' : undefined}
              bg={isActive ? undefined : 'bg.surface'}
              color={isActive ? undefined : 'fg.secondary'}
              borderColor={'border.strong'}
              fontWeight={'normal'}
              flexShrink={0}
              gap={'1.5'}
              px={'3'}
              aria-label={count > 0 ? `${label}(${count}件)` : label}
              aria-pressed={isActive}
              animation={isAppearing ? `${markAppear} 420ms cubic-bezier(0.34, 1.56, 0.64, 1) 120ms backwards` : undefined}
              sx={{ [REDUCED_MOTION]: { animation: 'none' } }}
              onClick={onToggle}
              >
        <Box key={bumpCount}
             as={'span'}
             display={'inline-flex'}
             gap={'1.5'}
             alignItems={'center'}
             // 星の弾みが終わるころに合わせて、少し遅れて弾む
             animation={bumpCount > 0 ? `${markBump} 360ms cubic-bezier(0.34, 1.56, 0.64, 1) 180ms` : undefined}
             sx={{ [REDUCED_MOTION]: { animation: 'none' } }}
             >
          {isActive ? <StarFill aria-hidden /> : <Star aria-hidden />}
          {/* 0件は数を出さない(星だけ) */}
          {count > 0 && <Box as={'span'} aria-hidden>{count}</Box>}
        </Box>
      </Button>
    </Tooltip>
  );
}
