import { Box, Button, Tooltip } from '@chakra-ui/react';
import { FiMonitor } from 'react-icons/fi';
import { buildSlidesPath } from '../utils/slides';
import type { AreaKey } from '../utils/eventAreas';

type SlidesLinkButtonProps = {
  selectedGroup: string | null;
  selectedKeyword: string | null;
  selectedArea: AreaKey | null;
};

// 「今後の開催予定」の見出しの行に置く、スライドモードの入口。
// 使うのはプロジェクターにつないだ PC から開く主催者なので、PC 幅(lg 以上)だけに出す。
// 今の絞り込みをそのまま引き継ぎ、新しいタブで開く。
// xl 以上は絞り込みのメニューが 3 つ並んで行が詰まるので、アイコンだけにする。
export function SlidesLinkButton({ selectedGroup, selectedKeyword, selectedArea }: SlidesLinkButtonProps) {
  const hasFilter = Boolean(selectedGroup || selectedKeyword || selectedArea);
  const label = hasFilter ? 'この条件でスライドで投影' : 'スライドで投影';
  return (
    <Tooltip label={label} hasArrow fontSize={'xs'} openDelay={300}>
      <Button as={'a'}
              href={buildSlidesPath({ group: selectedGroup, keyword: selectedKeyword, area: selectedArea })}
              target={'_blank'}
              rel={'noopener'}
              aria-label={label}
              display={{ base: 'none', lg: 'inline-flex' }}
              flex={'none'}
              size={'sm'}
              borderRadius={'full'}
              variant={'outline'}
              fontWeight={'normal'}
              bg={'bg.surface'}
              color={'fg.secondary'}
              borderColor={'border.strong'}
              gap={'2'}
              px={{ lg: '3', xl: '2.5' }}
              >
        <FiMonitor aria-hidden={true} />
        <Box as={'span'} display={{ base: 'inline', xl: 'none' }}>スライドで投影</Box>
      </Button>
    </Tooltip>
  );
}
