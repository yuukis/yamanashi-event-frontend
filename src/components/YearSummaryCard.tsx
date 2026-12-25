import { useId, useState, type ReactNode } from 'react';
import { Box, Button, Flex, Grid, Heading, Image, Link, LinkBox, LinkOverlay, Skeleton, SkeletonText, Stack, Text, Tooltip } from '@chakra-ui/react';
import { ArrowForwardIcon, ChevronDownIcon, ChevronUpIcon } from '@chakra-ui/icons';
import { SurfaceCard } from './PageLayout';
import type { ApiGroupActivity, ApiHeatmapBucket, ApiYearSummary } from '../types/events';
import { formatMonthCountTooltip, getBarHeightPercent, getGroupInitial } from '../utils/eventsSummary';
import { useLogoBackground } from '../utils/logoBackground';
import { buildYearArchivePath, buildYearGroupArchivePath } from '../utils/yearArchive';
import { VOICE_HEADING_PROPS } from '../voiceText';

// /groups の「活動中のコミュニティ」のカードと同じく、左に年とその年の様子、右にコミュニティを並べる
const CARD_COLUMNS = { base: 'minmax(0, 1fr)', lg: '16rem minmax(0, 1fr)' };
const CARD_PADDING = { base: '3', md: '4' };
const CHART_HEIGHT = { base: '28px', md: '32px' };
const BAR_WIDTH = { base: '3px', md: '4px' };
const SKELETON_BAR_HEIGHTS = [35, 55, 40, 70, 50, 85, 60, 45, 65, 30, 50, 40];
const SKELETON_COMMUNITY_COUNT = 3;

type YearSummaryCardProps = {
  summary: ApiYearSummary;
  months: ApiHeatmapBucket[];
  maxMonthCount: number;
};

// どの年も「記録の多いコミュニティが左上」という同じ決まりで並べる。
// 順位に見えないよう、件数そのものは出さない。
function sortGroupsByEventCount(groups: ApiGroupActivity[]): ApiGroupActivity[] {
  return [...groups].sort((a, b) => (
    b.event_count - a.event_count || (a.name ?? a.key).localeCompare(b.name ?? b.key, 'ja')
  ));
}

function YearHeading({ year, href }: { year: number; href?: string }) {
  // 年別一覧の大見出し「2026年のイベント」と同じく、英数字は Nunito・「年」は丸ゴシックにする
  return (
    <Heading as={'h2'}
             fontSize={{ base: '2xl', md: '3xl' }}
             fontWeight={'bold'}
             lineHeight={'1'}
             {...VOICE_HEADING_PROPS}
             color={'fg.default'}
             whiteSpace={'nowrap'}
             sx={{ fontVariantNumeric: 'tabular-nums' }}
             >
      {href ? (
        <Link href={href} color={'fg.default'} textDecoration={'none'} _hover={{ color: 'fg.primary', textDecoration: 'underline' }}>
          {year}年
        </Link>
      ) : `${year}年`}
    </Heading>
  );
}

function MonthChartFrame({ children }: { children: ReactNode }) {
  return (
    <Flex flexShrink={0}
          h={CHART_HEIGHT}
          align={'flex-end'}
          gap={'1px'}
          p={'1'}
          borderRadius={'md'}
          bg={'bg.subtle'}
          boxSizing={'content-box'}
          >
      {children}
    </Flex>
  );
}

// 月ごとの開催数のミニグラフ。高さは全年共通の基準なので、年どうしのボリュームも比べられる
function MonthMiniChart({ months, maxMonthCount }: { months: ApiHeatmapBucket[]; maxMonthCount: number }) {
  return (
    <MonthChartFrame>
      {months.map((bucket) => {
        const label = formatMonthCountTooltip(bucket.period, bucket.count);
        const hasEvents = bucket.count > 0;
        return (
          <Tooltip key={bucket.period} label={label} hasArrow fontSize={'xs'} openDelay={150}>
            <Box w={BAR_WIDTH}
                 h={`${getBarHeightPercent(bucket.count, maxMonthCount)}%`}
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
  );
}

function CommunityLogo({ group, size }: { group: ApiGroupActivity; size: string }) {
  // ロゴの外周の色で枠を塗り伸ばし、正方形でないロゴでも枠いっぱいに見せる
  const logoBackground = useLogoBackground(group.image_url);
  const name = group.name ?? group.key;
  return (
    <Box boxSize={size}
         flexShrink={0}
         bg={group.image_url ? logoBackground : 'bg.muted'}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={'lg'}
         overflow={'hidden'}
         display={'flex'}
         alignItems={'center'}
         justifyContent={'center'}
         >
      {group.image_url ? (
        <Image src={group.image_url} alt={''} boxSize={'100%'} fit={'contain'} loading={'lazy'} />
      ) : (
        // 汎用アイコンだとどのコミュニティか見分けがつかないため、名前の頭文字を出す
        <Text as={'span'} aria-hidden={'true'} fontSize={'sm'} fontWeight={'bold'} color={'fg.muted'}>
          {getGroupInitial(name)}
        </Text>
      )}
    </Box>
  );
}

function CommunityTile({ year, group }: { year: number; group: ApiGroupActivity }) {
  const name = group.name ?? group.key;
  return (
    <LinkBox as={'li'}
             listStyleType={'none'}
             display={'flex'}
             alignItems={'center'}
             gap={'2.5'}
             minW={0}
             bg={'bg.surface'}
             border={'1px solid'}
             borderColor={'border.default'}
             borderRadius={'lg'}
             px={'2'}
             py={'1.5'}
             transition={'border-color 150ms ease-out'}
             _hover={{ borderColor: 'border.strong' }}
             data-community={group.key}
             >
      <CommunityLogo group={group} size={'2rem'} />
      <LinkOverlay href={buildYearGroupArchivePath(year, group.key)}
                   minW={0}
                   textDecoration={'none'}
                   _hover={{ textDecoration: 'none' }}
                   aria-label={`${year}年の${name}のイベント`}
                   >
        <Text fontSize={'sm'} fontWeight={'bold'} color={'fg.default'} lineHeight={'short'} noOfLines={2}>{name}</Text>
      </LinkOverlay>
    </LinkBox>
  );
}

// スマホは名前付きのタイルだと縦に長くなるため、ロゴだけをそろった格子で見せる
function CommunityLogoGrid({ year, groups }: { year: number; groups: ApiGroupActivity[] }) {
  return (
    <Box as={'ul'}
         display={{ base: 'grid', md: 'none' }}
         gridTemplateColumns={'repeat(auto-fill, 2.5rem)'}
         gap={'2'}
         aria-label={`${year}年にイベントの記録があるコミュニティ`}
         >
      {groups.map((group) => (
        <Box as={'li'} key={group.key} listStyleType={'none'}>
          <Link href={buildYearGroupArchivePath(year, group.key)}
                display={'block'}
                borderRadius={'lg'}
                aria-label={`${year}年の${group.name ?? group.key}のイベント`}
                data-community-logo={group.key}
                >
            <CommunityLogo group={group} size={'2.5rem'} />
          </Link>
        </Box>
      ))}
    </Box>
  );
}

function YearListLink({ year, display }: { year: number; display: Record<string, string> }) {
  return (
    <Link href={buildYearArchivePath(year)}
          fontSize={'sm'}
          fontWeight={'bold'}
          color={'fg.primarySoft'}
          textDecoration={'none'}
          display={display}
          alignItems={'center'}
          gap={'1'}
          >
      {year}年のイベント一覧へ <ArrowForwardIcon />
    </Link>
  );
}

// 記録のない年は、年と「記録なし」だけの細いカードにする
function EmptyYearCard({ year }: { year: number }) {
  return (
    <SurfaceCard as={'article'} px={CARD_PADDING} py={'3'} display={'flex'} alignItems={'baseline'} gap={'3'}>
      <YearHeading year={year} />
      <Text fontSize={'sm'} color={'fg.muted'}>記録なし</Text>
    </SurfaceCard>
  );
}

export function YearSummaryCard({ summary, months, maxMonthCount }: YearSummaryCardProps) {
  const [showNames, setShowNames] = useState(false);
  const tilesId = useId();

  if (summary.event_count === 0 && summary.groups.length === 0) {
    return <EmptyYearCard year={summary.year} />;
  }

  const year = summary.year;
  const groups = sortGroupsByEventCount(summary.groups);

  return (
    <SurfaceCard as={'article'} p={CARD_PADDING}>
      <Grid templateColumns={CARD_COLUMNS} gap={{ base: '3', lg: '6' }}>
        <Stack spacing={'2'} minW={0}>
          <Flex align={'center'} gap={'3'}>
            <YearHeading year={year} href={buildYearArchivePath(year)} />
            <MonthMiniChart months={months} maxMonthCount={maxMonthCount} />
          </Flex>
          <YearListLink year={year} display={{ base: 'none', lg: 'inline-flex' }} />
        </Stack>

        {groups.length > 0 && (
          <Stack spacing={'2'} minW={0}>
            {!showNames && <CommunityLogoGrid year={year} groups={groups} />}
            <Box as={'ul'}
                 id={tilesId}
                 display={{ base: showNames ? 'grid' : 'none', md: 'grid' }}
                 gridTemplateColumns={{ base: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }}
                 alignContent={'start'}
                 gap={'2'}
                 aria-label={`${year}年にイベントの記録があるコミュニティ`}
                 >
              {groups.map((group) => (
                <CommunityTile key={group.key} year={year} group={group} />
              ))}
            </Box>
            <Button display={{ base: 'inline-flex', md: 'none' }}
                    alignSelf={'flex-start'}
                    size={'xs'}
                    variant={'ghost'}
                    fontWeight={'normal'}
                    color={'fg.muted'}
                    px={'1'}
                    aria-expanded={showNames}
                    aria-controls={tilesId}
                    onClick={() => setShowNames((value) => !value)}
                    rightIcon={showNames ? <ChevronUpIcon /> : <ChevronDownIcon />}
                    >
              {showNames ? 'ロゴだけにする' : '名前で見る'}
            </Button>
          </Stack>
        )}
      </Grid>
      <YearListLink year={year} display={{ base: 'inline-flex', lg: 'none' }} />
    </SurfaceCard>
  );
}

export function YearSummaryCardSkeleton() {
  return (
    <SurfaceCard p={CARD_PADDING}>
      <Grid templateColumns={CARD_COLUMNS} gap={{ base: '3', lg: '6' }}>
        <Stack spacing={'2'}>
          <Flex align={'center'} gap={'3'}>
            <Skeleton h={{ base: '6', md: '8' }} w={{ base: '5rem', md: '6rem' }} borderRadius={'sm'} />
            <MonthChartFrame>
              {SKELETON_BAR_HEIGHTS.map((heightPct, i) => (
                <Skeleton key={i} w={BAR_WIDTH} h={`${heightPct}%`} borderRadius={'1px 1px 0 0'} />
              ))}
            </MonthChartFrame>
          </Flex>
          <SkeletonText noOfLines={1} w={'10rem'} skeletonHeight={'3'} display={{ base: 'none', lg: 'block' }} />
        </Stack>
        <Grid templateColumns={{ base: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' }} gap={'2'}>
          {Array.from({ length: SKELETON_COMMUNITY_COUNT }).map((_, i) => (
            <Skeleton key={i} h={'2.75rem'} borderRadius={'lg'} />
          ))}
        </Grid>
      </Grid>
    </SurfaceCard>
  );
}
