import { LinkBox, LinkOverlay, Box, Flex, Tooltip, Image, Center, Text, Skeleton, SkeletonCircle } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import type { ApiHeatmapBucket, ApiYearSummary } from '../types/events';
import { formatMonthCountTooltip, getBarHeightPercent, getGroupInitial } from '../utils/eventsSummary';
import { buildGroupPagePath } from '../utils/groupPage';

const AVATAR_SIZE = { base: '24px', md: '30px', lg: '36px' };
const AVATAR_RING = '0 0 0 1px var(--chakra-colors-gray-200)';
const CHART_HEIGHT = { base: '32px', lg: '40px' };
const BAR_WIDTH = { base: '3px', md: '4px', lg: '5px' };
const BAR_GAP = '1px';
const ROW_GAP = { base: '2', md: '4', lg: '6' };
const ROW_PX = { base: '3', md: '5', lg: '6' };
const ROW_PY = { base: '3', lg: '4' };
const AVATAR_GAP = { base: '1', md: '2' };
const SKELETON_BAR_HEIGHTS = [35, 55, 40, 70, 50, 85, 60, 45, 65, 30, 50, 40];
const SKELETON_AVATAR_COUNT = 5;

type YearSummaryCardProps = {
  summary: ApiYearSummary;
  months: ApiHeatmapBucket[];
  maxMonthCount: number;
};

function YearLabel({ children }: { children: ReactNode }) {
  return (
    <Box flexShrink={0} w={{ base: '3.25rem', md: '4.5rem', lg: '5.5rem' }}>
      {children}
    </Box>
  );
}

function Divider() {
  return <Box alignSelf={'stretch'} w={'1px'} bg={'border.subtle'} flexShrink={0} />;
}

function MonthChartFrame({ children }: { children: ReactNode }) {
  return (
    <Flex flexShrink={0}
          h={CHART_HEIGHT}
          align={'flex-end'}
          gap={BAR_GAP}
          p={{ base: '1', md: '1.5' }}
          borderRadius={'md'}
          bg={'bg.subtle'}
          boxSizing={'content-box'}
          >
      {children}
    </Flex>
  );
}

export function YearSummaryCard({ summary, months, maxMonthCount }: YearSummaryCardProps) {
  return (
    <LinkBox as={'article'}
             className={'events-year-card'}
             display={'flex'}
             alignItems={'center'}
             gap={ROW_GAP}
             borderRadius={'xl'}
             border={'1px solid'}
             borderColor={'border.default'}
             bg={'bg.surface'}
             px={ROW_PX}
             py={ROW_PY}
             _hover={{ borderColor: 'border.strong', shadow: 'sm' }}
             transition={'box-shadow 120ms ease-out, border-color 120ms ease-out'}
             >
      <YearLabel>
        <LinkOverlay href={`/events/${summary.year}`} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
          <Text fontSize={{ base: '2xl', md: '3xl', lg: '4xl' }}
                fontWeight={'300'}
                lineHeight={1}
                color={'fg.default'}
                whiteSpace={'nowrap'}
                sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
            {summary.year}
          </Text>
        </LinkOverlay>
      </YearLabel>

      <Divider />

      <Flex flex={'1'} minW={'0'} align={'center'} gap={AVATAR_GAP} wrap={'wrap'}>
        {summary.groups.length > 0 ? (
          summary.groups.map((group) => {
            const name = group.name ?? group.key;
            return (
              <Tooltip key={group.key} label={name} hasArrow fontSize={'xs'}>
                <Center as={'a'}
                        href={buildGroupPagePath(group.key)}
                        position={'relative'}
                        zIndex={1}
                        boxSize={AVATAR_SIZE}
                        borderRadius={'full'}
                        bg={'bg.muted'}
                        boxShadow={AVATAR_RING}
                        overflow={'hidden'}
                        flexShrink={0}
                        tabIndex={0}
                        aria-label={`${name}のページを見る`}
                        data-avatar={group.key}
                        textDecoration={'none'}
                        _hover={{ boxShadow: '0 0 0 2px var(--chakra-colors-gray-400)', textDecoration: 'none' }}
                        _focusVisible={{ boxShadow: 'outline' }}
                        >
                  {group.image_url ? (
                    <Image src={group.image_url} boxSize={'100%'} fit={'cover'} alt={''} />
                  ) : (
                    // 汎用アイコンだとどのコミュニティか見分けがつかないため、名前の頭文字を出す
                    <Text as={'span'} aria-hidden={'true'} fontSize={{ base: 'xs', lg: 'sm' }} fontWeight={'bold'} color={'fg.muted'}>
                      {getGroupInitial(name)}
                    </Text>
                  )}
                </Center>
              </Tooltip>
            );
          })
        ) : (
          <Text fontSize={'sm'} color={'fg.subtle'} whiteSpace={'nowrap'}>活動記録なし</Text>
        )}
      </Flex>

      <Divider />

      <MonthChartFrame>
        {months.map((bucket) => {
          const heightPct = getBarHeightPercent(bucket.count, maxMonthCount);
          const label = formatMonthCountTooltip(bucket.period, bucket.count);
          const hasEvents = bucket.count > 0;
          return (
            <Tooltip key={bucket.period} label={label} hasArrow fontSize={'xs'} openDelay={150}>
              <Box position={'relative'}
                   zIndex={1}
                   w={BAR_WIDTH}
                   h={`${heightPct}%`}
                   minH={'1px'}
                   borderRadius={'1px 1px 0 0'}
                   bg={hasEvents ? 'activity.bar' : 'bg.emphasized'}
                   _hover={{ bg: hasEvents ? 'activity.barHover' : 'bg.strong' }}
                   tabIndex={0}
                   aria-label={label}
                   data-month-bar={bucket.period}
                   data-has-events={hasEvents}
                   />
            </Tooltip>
          );
        })}
      </MonthChartFrame>
    </LinkBox>
  );
}

export function YearSummaryCardSkeleton() {
  return (
    <Flex alignItems={'center'}
          className={'events-year-card'}
          gap={ROW_GAP}
          borderRadius={'xl'}
          border={'1px solid'}
          borderColor={'border.default'}
          bg={'bg.surface'}
          px={ROW_PX}
          py={ROW_PY}
          >
      <YearLabel>
        <Skeleton h={{ base: '6', md: '8', lg: '9' }} w={'100%'} borderRadius={'sm'} />
      </YearLabel>

      <Divider />

      <Flex flex={'1'} minW={'0'} align={'center'} gap={AVATAR_GAP} wrap={'wrap'}>
        {Array.from({ length: SKELETON_AVATAR_COUNT }).map((_, i) => (
          <SkeletonCircle key={i} size={AVATAR_SIZE} flexShrink={0} />
        ))}
      </Flex>

      <Divider />

      <MonthChartFrame>
        {SKELETON_BAR_HEIGHTS.map((heightPct, i) => (
          <Skeleton key={i} w={BAR_WIDTH} h={`${heightPct}%`} borderRadius={'1px 1px 0 0'} />
        ))}
      </MonthChartFrame>
    </Flex>
  );
}
