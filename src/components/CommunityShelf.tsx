import {
  AspectRatio,
  Badge,
  Box,
  Grid,
  Heading,
  HStack,
  Image,
  Link,
  LinkBox,
  LinkOverlay,
  SimpleGrid,
  Skeleton,
  SkeletonText,
  Stack,
  Text,
} from '@chakra-ui/react';
import { ArrowForwardIcon } from '@chakra-ui/icons';
import { People } from '@chakra-icons/bootstrap';
import { FiGlobe, FiMapPin } from 'react-icons/fi';
import { SurfaceCard } from './PageLayout';
import { buildGroupPagePath } from '../utils/groupPage';
import { getEventArea, getEventLocality } from '../utils/eventAreas';
import type { ActivityMonth, CommunityShelf as CommunityShelfData } from '../utils/communityDirectory';
import type { ApiEvent, ApiGroup } from '../types/events';
import { useLogoBackground } from '../utils/logoBackground';
import { useMemo, useRef } from 'react';
import { enrichEventsWithGroups } from '../utils/eventGroups';
import { PRESS_TRANSITION, REDUCED_MOTION } from '../utils/animations';
import { useEventBodyData } from './useEventBodyData';
import { getEventDescriptionYear } from '../utils/eventDescriptionYear';
import { EventDetailPanel } from './EventDetailPanel';
import { OpenDetailButton, PRESSED, SELECTED_RING_SHADOW } from './EventListCard';

const DAY_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

function formatShortDate(startedAt: string, now: Date): string {
  const date = new Date(startedAt);
  const monthDay = `${date.getMonth() + 1}/${date.getDate()}(${DAY_OF_WEEK[date.getDay()]})`;
  return date.getFullYear() === now.getFullYear() ? monthDay : `${date.getFullYear()}/${monthDay}`;
}

function GroupLogo({ group, size }: { group: ApiGroup; size: string }) {
  // ロゴの外周の色で枠を塗り伸ばす。ロゴが無いときは人のアイコンを面の色の上に出す
  const logoBackground = useLogoBackground(group.image_url);
  return (
    <Box boxSize={size}
         flexShrink={0}
         bg={group.image_url ? logoBackground : 'bg.surface'}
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
        <People boxSize={'50%'} color={'fg.faint'} />
      )}
    </Box>
  );
}

function activityCellColor(month: ActivityMonth): string {
  if (month.count > 0) {
    return month.count === 1 ? 'activity.pastLow' : 'activity.pastHigh';
  }
  if (month.upcomingCount > 0) {
    return month.upcomingCount === 1 ? 'activity.upcomingLow' : 'activity.upcomingHigh';
  }
  return 'bg.emphasized';
}

function activityCellLabel(month: ActivityMonth): string {
  const parts = [
    month.count > 0 ? `開催${month.count}回` : null,
    month.upcomingCount > 0 ? `予定${month.upcomingCount}回` : null,
  ].filter(Boolean);
  return `${month.year}年${month.month}月: ${parts.length > 0 ? parts.join('・') : 'なし'}`;
}

// 直近12か月の開催状況と、その先の開催予定を月ごとのマス目で見せる。
// 開催済みは緑、予定は「次回」と同じ珊瑚色。今月より先の月は少し離して置く。
export function ActivityStrip({ months }: { months: ActivityMonth[] }) {
  const activeMonthCount = months.filter((month) => !month.isFuture && month.count > 0).length;
  const upcomingMonthCount = months.filter((month) => month.upcomingCount > 0).length;
  return (
    <HStack spacing={'1'}
            role={'img'}
            aria-label={[
              `直近12か月のうち${activeMonthCount}か月で開催`,
              upcomingMonthCount > 0 ? `${upcomingMonthCount}か月に開催予定あり` : null,
            ].filter(Boolean).join('、')}
            >
      {months.map((month, index) => (
        <Box key={`${month.year}-${month.month}`}
             title={activityCellLabel(month)}
             boxSize={'2.5'}
             borderRadius={'sm'}
             bg={activityCellColor(month)}
             ml={month.isFuture && !months[index - 1]?.isFuture ? '2' : undefined}
             opacity={month.isFuture && month.upcomingCount === 0 ? 0.6 : 1}
             />
      ))}
    </HStack>
  );
}

// 画像は切り取らずに収め、余白はぼかした同じ画像で埋める(イベント一覧のカードと同じ見せ方)。
function EventThumbnail({ event, group }: { event: ApiEvent; group: ApiGroup }) {
  return (
    <AspectRatio ratio={16 / 9} bg={'bg.muted'} overflow={'hidden'}>
      {event.image_url ? (
        <Box>
          <Box position={'absolute'}
               inset={'-4'}
               bgImage={`url(${JSON.stringify(event.image_url)})`}
               bgSize={'cover'}
               bgPosition={'center'}
               filter={'blur(16px)'}
               opacity={0.5}
               aria-hidden
               />
          <Image src={event.image_url} alt={''} position={'relative'} w={'100%'} h={'100%'} fit={'contain'} loading={'lazy'} />
        </Box>
      ) : (
        <Box display={'flex'} alignItems={'center'} justifyContent={'center'}>
          <GroupLogo group={group} size={'40%'} />
        </Box>
      )}
    </AspectRatio>
  );
}

// 押すと、ほかの一覧のカードと同じく詳細パネルが開く。元ページへはパネルから行ける。
function ShelfEventCard({ event, isNext, group, now }: { event: ApiEvent; isNext: boolean; group: ApiGroup; now: Date }) {
  const isOnline = getEventArea(event) === 'online';
  const place = isOnline ? 'オンライン' : (getEventLocality(event) ?? event.place);
  const eventWithGroup = useMemo(() => enrichEventsWithGroups([event], [group])[0], [event, group]);
  const d = useEventBodyData({
    event: eventWithGroup,
    enableSummarizer: true,
    // 棚には去年のイベントも並ぶため、説明文は開催した年から引く
    summaryDescriptionYear: getEventDescriptionYear(event),
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  // PC では棚が見えたままなので、どのカードの詳細を開いているかを枠で示す
  const isSelected = d.isDetailOpen && d.isSidePanel;
  const borderColor = isSelected ? 'fg.primary' : isNext ? 'impact.300' : 'border.default';
  return (
    <>
    <Box as={'article'}
         ref={d.cardRef}
         position={'relative'}
         role={'group'}
         h={'100%'}
         display={'grid'}
         gridTemplateColumns={{ base: '6.5rem minmax(0, 1fr)', md: 'minmax(0, 1fr)' }}
         alignItems={'start'}
         bg={'bg.surface'}
         border={'1px solid'}
         borderColor={borderColor}
         borderRadius={'lg'}
         boxShadow={isSelected ? SELECTED_RING_SHADOW : undefined}
         overflow={'hidden'}
         transition={`${PRESS_TRANSITION}, box-shadow 150ms ease-out, border-color 150ms ease-out`}
         _hover={isSelected ? undefined : { md: { boxShadow: 'md', borderColor: isNext ? 'impact.400' : 'border.strong' } }}
         sx={{
           [PRESSED]: { transform: 'scale(0.985)', transitionDuration: '80ms' },
           [REDUCED_MOTION]: { [PRESSED]: { transform: 'none' } },
         }}
         >
      <OpenDetailButton d={d} triggerRef={triggerRef} borderRadius={'lg'} />
      {/* 画像は重なり順で奥のボタンより手前に来るため、押したときはボタンへ通す */}
      <Box alignSelf={{ base: 'stretch', md: 'auto' }} display={{ base: 'flex', md: 'block' }} alignItems={'center'} bg={'bg.muted'} pointerEvents={'none'}>
        <Box w={'100%'}>
          <EventThumbnail event={event} group={group} />
        </Box>
      </Box>
      <Stack spacing={'1'} px={'3'} py={{ base: '2', md: '3' }} minW={0}>
        <HStack spacing={'2'} fontSize={'xs'} color={'fg.muted'} minW={0}>
          {isNext && (
            <Badge bg={'impact.700'} color={'white'} borderRadius={'full'} px={'2'} flexShrink={0}>次回</Badge>
          )}
          <Text as={'span'} fontWeight={'bold'} color={'fg.default'} flexShrink={0} sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {formatShortDate(event.started_at, now)}
          </Text>
          {place && (
            <HStack as={'span'} spacing={'1'} minW={0}>
              <Box as={isOnline ? FiGlobe : FiMapPin} flexShrink={0} aria-hidden />
              <Text as={'span'} noOfLines={1}>{place}</Text>
            </HStack>
          )}
        </HStack>
        <Heading as={'h4'} fontSize={'sm'} lineHeight={'short'} color={isSelected ? 'fg.primary' : 'fg.default'} noOfLines={2} _groupHover={{ color: 'fg.primary' }}>
          {event.title}
        </Heading>
      </Stack>
    </Box>
    <EventDetailPanel d={d} triggerRef={triggerRef} />
    </>
  );
}

// 活動中のコミュニティ1つ分の「棚」。左にプロフィールと活動のリズム、
// 右に直近のイベントを並べる。
// eventsLabel は並べたイベントの一覧の読み上げ名(既定は「〇〇の直近のイベント」)。
export function CommunityShelf({ shelf, now, eventsLabel }: { shelf: CommunityShelfData; now: Date; eventsLabel?: string }) {
  const { group } = shelf;
  const groupPath = buildGroupPagePath(group.key);
  const titleId = `community-${group.key}-title`;
  const hasActivity = shelf.activityMonths.some((month) => month.count > 0 || month.upcomingCount > 0);
  // 「この1年で0回開催」とは書かない
  const stats = [
    shelf.recentEventCount > 0 ? `この1年で${shelf.recentEventCount}回開催` : null,
    shelf.isMonthly ? 'ほぼ毎月' : null,
    (group.member_users_count ?? 0) > 0 ? `メンバー${group.member_users_count}人` : null,
  ].filter((part): part is string => Boolean(part));

  return (
    <SurfaceCard as={'article'} aria-labelledby={titleId}>
      <Grid templateColumns={{ base: 'minmax(0, 1fr)', lg: '16rem minmax(0, 1fr)' }} gap={{ base: '4', lg: '6' }}>
        <Stack spacing={'3'} minW={0}>
          <HStack spacing={'3'} align={'flex-start'}>
            <GroupLogo group={group} size={'3rem'} />
            <Box minW={0}>
              <Heading as={'h3'} id={titleId} size={'sm'} lineHeight={'short'}>
                <Link href={groupPath} color={'fg.default'} textDecoration={'none'} _hover={{ color: 'fg.primary', textDecoration: 'underline' }}>
                  {group.title}
                </Link>
              </Heading>
              {group.sub_title && (
                <Text fontSize={'sm'} color={'fg.muted'} mt={'1'} noOfLines={2}>{group.sub_title}</Text>
              )}
            </Box>
          </HStack>
          {(hasActivity || stats.length > 0 || shelf.nextEvent) && (
            <Stack spacing={'1.5'}>
              {/* 草に出す開催も予定もなければ、マス目ごと詰める */}
              {hasActivity && <ActivityStrip months={shelf.activityMonths} />}
              {stats.length > 0 && (
                <Text fontSize={'xs'} color={'fg.muted'}>{stats.join(' · ')}</Text>
              )}
              {shelf.nextEvent && (
                <Text fontSize={'xs'} color={'fg.impactStrong'} fontWeight={'bold'}>
                  次回 {formatShortDate(shelf.nextEvent.started_at, now)}
                </Text>
              )}
            </Stack>
          )}
          <Link href={groupPath}
                fontSize={'sm'}
                fontWeight={'bold'}
                color={'fg.primarySoft'}
                textDecoration={'none'}
                display={{ base: 'none', lg: 'inline-flex' }}
                alignItems={'center'}
                gap={'1'}
                aria-label={`${group.title}のページへ`}
                >
            コミュニティページへ <ArrowForwardIcon />
          </Link>
        </Stack>

        {/* スマホは横長の行を縦に、md 以上は3枚を横に並べる。 */}
        <Box as={'ul'}
             listStyleType={'none'}
             display={'grid'}
             gridTemplateColumns={{ base: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' }}
             gap={{ base: '2', md: '3' }}
             aria-label={eventsLabel ?? `${group.title}の直近のイベント`}
             >
          {shelf.shelfEvents.map((event) => (
            <Box as={'li'} key={event.uid} minW={0}>
              <ShelfEventCard event={event} group={group} isNext={event.uid === shelf.nextEvent?.uid} now={now} />
            </Box>
          ))}
        </Box>
      </Grid>
      <Link href={groupPath}
            mt={'3'}
            fontSize={'sm'}
            fontWeight={'bold'}
            color={'fg.primarySoft'}
            textDecoration={'none'}
            display={{ base: 'inline-flex', lg: 'none' }}
            alignItems={'center'}
            gap={'1'}
            aria-label={`${group.title}のページへ`}
            >
        コミュニティページへ <ArrowForwardIcon />
      </Link>
    </SurfaceCard>
  );
}

export function CommunityShelfSkeleton() {
  return (
    <SurfaceCard>
      <Grid templateColumns={{ base: 'minmax(0, 1fr)', lg: '16rem minmax(0, 1fr)' }} gap={{ base: '4', lg: '6' }}>
        <Stack spacing={'3'}>
          <HStack spacing={'3'}>
            <Skeleton boxSize={'3rem'} borderRadius={'lg'} />
            <SkeletonText flex={'1'} noOfLines={2} skeletonHeight={'3'} />
          </HStack>
          <Skeleton h={'2.5'} w={'60%'} />
        </Stack>
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={{ base: '2', md: '3' }}>
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} h={{ base: '4rem', md: '10rem' }} borderRadius={'lg'} />
          ))}
        </SimpleGrid>
      </Grid>
    </SurfaceCard>
  );
}

// 「このほかのコミュニティ」の一覧の1行。
export function OtherCommunityRow({ group }: { group: ApiGroup }) {
  return (
    <LinkBox as={'li'}
             listStyleType={'none'}
             display={'flex'}
             alignItems={'center'}
             gap={'3'}
             bg={'bg.surface'}
             border={'1px solid'}
             borderColor={'border.default'}
             borderRadius={'lg'}
             px={'3'}
             py={'2.5'}
             transition={'border-color 150ms ease-out'}
             _hover={{ borderColor: 'border.emphasized' }}
             >
      <GroupLogo group={group} size={'2.25rem'} />
      <Box minW={0}>
        <LinkOverlay href={buildGroupPagePath(group.key)} textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
          {/* 「…CoderDojo韮崎」「…CoderDojo北杜」のように末尾で見分ける名前があるため、2行まで出す。 */}
          <Text fontSize={'sm'} fontWeight={'bold'} color={'fg.default'} noOfLines={2}>{group.title}</Text>
        </LinkOverlay>
        {group.sub_title && (
          <Text fontSize={'xs'} color={'fg.muted'} noOfLines={1}>{group.sub_title}</Text>
        )}
      </Box>
    </LinkBox>
  );
}
