import { Box, Stack } from '@chakra-ui/react';
import { AnimatePresence } from 'framer-motion';
import { AnimatedEventItem } from './AnimatedEventItem';
import { EventListCard, EventListRow, SkeletonEventListCard, SkeletonEventListRows } from './EventListCard';
import type { SearchTerm } from '../utils/searchText';
import type { EventWithGroup } from '../types/events';

export type EventListItem = {
  event: EventWithGroup;
  anchorId?: string;
  summaryDescriptionYear?: number;
};

// 表示の形はページごとに決める。
// card: 1件ずつのカード(これからのイベント向け)
// row: 白い枠の中に1行ずつ並べる(件数の多い一覧・過去のイベント向け)
export type EventListLayout = 'card' | 'row';

type EventListViewProps = {
  items: EventListItem[];
  layout: EventListLayout;
  selectedKeyword?: string | null;
  onKeywordClick?: (keyword: string) => void;
  enableSummarizer?: boolean;
  summaryDescriptionYear?: number;
  // コミュニティ名を出すか(1つのコミュニティのページでは false)
  showGroupName?: boolean;
  // 検索した言葉。当たった部分に色を付ける(row だけ)
  searchTerms?: SearchTerm[];
};

export function EventListView({
  items,
  layout,
  selectedKeyword,
  onKeywordClick,
  enableSummarizer,
  summaryDescriptionYear,
  showGroupName = true,
  searchTerms,
}: EventListViewProps) {
  if (layout === 'row') {
    return (
      <Box mx={{ base: '4', md: '0' }}
           bg={'bg.surface'}
           border={'1px solid'}
           borderColor={'border.default'}
           borderRadius={'xl'}
           boxShadow={'xs'}
           overflow={'hidden'}
           sx={{ '& > *:not(:last-child)': { borderBottom: '1px solid', borderColor: 'border.subtle' } }}
           >
        <AnimatePresence initial={false}>
          {items.map(({ event, anchorId, summaryDescriptionYear: itemSummaryDescriptionYear }) => (
            <AnimatedEventItem key={event.uid}>
              <EventListRow event={event}
                            anchorId={anchorId}
                            selectedKeyword={selectedKeyword}
                            onKeywordClick={onKeywordClick}
                            enableSummarizer={enableSummarizer}
                            summaryDescriptionYear={itemSummaryDescriptionYear ?? summaryDescriptionYear}
                            showGroupName={showGroupName}
                            searchTerms={searchTerms}
                            />
            </AnimatedEventItem>
          ))}
        </AnimatePresence>
      </Box>
    );
  }

  return (
    <Stack spacing={'3'} px={{ base: '4', md: '0' }}>
      <AnimatePresence initial={false}>
        {items.map(({ event, anchorId, summaryDescriptionYear: itemSummaryDescriptionYear }) => (
          <AnimatedEventItem key={event.uid}>
            <EventListCard event={event}
                           anchorId={anchorId}
                           selectedKeyword={selectedKeyword}
                           onKeywordClick={onKeywordClick}
                           enableSummarizer={enableSummarizer}
                           summaryDescriptionYear={itemSummaryDescriptionYear ?? summaryDescriptionYear}
                           showGroupName={showGroupName}
                           />
          </AnimatedEventItem>
        ))}
      </AnimatePresence>
    </Stack>
  );
}

export function SkeletonEventListView({ layout }: { layout: EventListLayout }) {
  if (layout === 'row') {
    return (
      <Box mx={{ base: '4', md: '0' }}>
        <SkeletonEventListRows />
      </Box>
    );
  }
  return (
    <Stack spacing={'3'} px={{ base: '4', md: '0' }}>
      <SkeletonEventListCard />
      <SkeletonEventListCard />
    </Stack>
  );
}
