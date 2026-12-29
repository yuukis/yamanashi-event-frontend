import { Box, Button, Tooltip } from '@chakra-ui/react';
import { Star, StarFill } from '@chakra-icons/bootstrap';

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
              onClick={onToggle}
              >
        {isActive ? <StarFill aria-hidden /> : <Star aria-hidden />}
        {/* 0件は数を出さない(星だけ) */}
        {count > 0 && <Box as={'span'} aria-hidden>{count}</Box>}
      </Button>
    </Tooltip>
  );
}
