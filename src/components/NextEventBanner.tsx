import { useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  HStack,
  Text,
  Badge,
  Link,
  Image,
  Skeleton,
} from '@chakra-ui/react';
import { People } from '@chakra-icons/bootstrap';
import { WidgetEventError } from './WidgetEventItem';
import { subscribeNow, getNow } from '../utils/nowTicker';
import { formatEventDateKey } from '../utils/eventAnchors';
import type { ApiEvent, ApiGroupDetail } from '../types/events';
import { DayOfWeek } from './DayOfWeek';
import { buildEmbeddedEventLink } from '../utils/eventPage';
import { buildGroupPageUrl } from '../utils/groupPage';

const DAY_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

type NextEventBannerProps = {
  isLoading: boolean;
  group: ApiGroupDetail | null;
  nextEvent: ApiEvent | null;
  errorMessage: string;
};

const EVENT_THUMBNAIL_HEIGHT = '96px';
const DEFAULT_BORDER_SHADOW = 'inset 0 0 0 1px var(--chakra-colors-border-default)';
const STATUS_BORDER_SHADOW = 'inset 0 0 0 2px #ff6e61';

// バナー全体をイベントページへのリンクにする。リンク先が無い(不正なURLを
// 取り除いた)イベントでは、リンクにせず中身だけを出す。
function BannerLink({ url, label, children }: { url: string | null; label: string; children: ReactNode }) {
  if (!url) {
    return <Box h={'100%'}>{children}</Box>;
  }
  return (
    <Link href={url}
          isExternal
          aria-label={label}
          display={'block'}
          h={'100%'}
          textDecoration={'none'}
          _hover={{ textDecoration: 'none', bg: 'bg.subtle' }}
          >
      {children}
    </Link>
  );
}

function EventThumbnail({ nextEvent }: { nextEvent: ApiEvent }) {
  return (
    <Box flexShrink={0} h={'100%'} w={'50%'} maxW={'170px'} overflow={'hidden'}>
      {nextEvent.image_url ? (
        <Image src={nextEvent.image_url} w={'100%'} h={'100%'} objectFit={'cover'} alt={''} />
      ) : (
        <Box className={'scroll-row-bg-pattern'} w={'100%'} h={'100%'} />
      )}
    </Box>
  );
}

// 予定が無いときも、過去の開催が見られるコミュニティのページへ行けるようにする(新しいタブ)
function GroupLogo({ group }: { group: ApiGroupDetail | null }) {
  const logo = (
    <Box boxSize={'12'}
         bg={'bg.subtle'}
         borderRadius={'md'}
         border={'1px solid'}
         borderColor={'border.subtle'}
         display={'flex'}
         alignItems={'center'}
         justifyContent={'center'}
         flexShrink={0}
         overflow={'hidden'}
         >
      {group?.image_url ? (
        <Image src={group.image_url} boxSize={'100%'} fit={'contain'} alt={group.title} />
      ) : (
        <People boxSize={'5'} color={'fg.faint'} />
      )}
    </Box>
  );
  if (!group) {
    return logo;
  }
  return (
    <Link href={buildGroupPageUrl(group.key)}
          isExternal
          aria-label={`${group.title}のページを見る`}
          flexShrink={0}
          _hover={{ opacity: 0.8 }}
          >
      {logo}
    </Link>
  );
}

export function NextEventBanner({ isLoading, group, nextEvent, errorMessage }: NextEventBannerProps) {
  const now = useSyncExternalStore(subscribeNow, getNow);

  if (isLoading) {
    return (
      <Box bg={'bg.surface'} h={EVENT_THUMBNAIL_HEIGHT} borderRadius={'md'} overflow={'hidden'} boxShadow={DEFAULT_BORDER_SHADOW}>
        <HStack spacing={'3'} align={'stretch'} h={'100%'}>
          <Skeleton flexShrink={0} h={'100%'} w={'50%'} maxW={'170px'} />
          <Box minW={0} flex={'1'} py={'3'} pr={'3'} display={'flex'} flexDirection={'column'} justifyContent={'center'}>
            <Skeleton height={'0.75rem'} width={'30%'} mb={'2'} />
            <Skeleton height={'0.875rem'} width={'80%'} />
          </Box>
        </HStack>
      </Box>
    );
  }

  if (errorMessage) {
    return (
      <Box bg={'bg.surface'} h={EVENT_THUMBNAIL_HEIGHT} p={'3'} display={'flex'} alignItems={'center'} borderRadius={'md'} overflow={'hidden'} boxShadow={DEFAULT_BORDER_SHADOW}>
        <WidgetEventError message={errorMessage || undefined} />
      </Box>
    );
  }

  if (!nextEvent) {
    return (
      <Box bg={'bg.surface'} h={EVENT_THUMBNAIL_HEIGHT} p={'3'} borderRadius={'md'} overflow={'hidden'} boxShadow={DEFAULT_BORDER_SHADOW}>
        <HStack spacing={'3'} align={'center'} h={'100%'}>
          <GroupLogo group={group} />
          <Box minW={0} flex={'1'}>
            <Text fontSize={'sm'} color={'fg.muted'}>現在予定されているイベントはありません。</Text>
          </Box>
        </HStack>
      </Box>
    );
  }

  const start_date = new Date(nextEvent.started_at);
  const end_date = new Date(nextEvent.ended_at);
  const now_year = now.getFullYear();
  const start_year = start_date.getFullYear();
  const start_month = start_date.getMonth() + 1;
  const start_day = start_date.getDate();
  const start_dow = DAY_OF_WEEK[start_date.getDay()];
  const start_time = start_date.getHours() + ':' + ('0' + start_date.getMinutes()).slice(-2);
  const is_today = formatEventDateKey(start_date) === formatEventDateKey(now);
  const has_ended = now.getTime() > end_date.getTime();
  const is_ongoing = now.getTime() >= start_date.getTime() && !has_ended;
  const show_status_badge = (is_today || is_ongoing) && !has_ended;

  return (
    <Box bg={'bg.surface'}
         h={EVENT_THUMBNAIL_HEIGHT}
         position={'relative'}
         borderRadius={'md'}
         overflow={'hidden'}
         >
      <BannerLink url={buildEmbeddedEventLink(nextEvent)} label={nextEvent.title}>
        <HStack spacing={'3'} align={'stretch'} h={'100%'}>
          <EventThumbnail nextEvent={nextEvent} />
          <Box minW={0} flex={'1'} py={'3'} pr={'3'} display={'flex'} flexDirection={'column'} justifyContent={'center'} overflow={'hidden'}>
            {/* 日付の書き方はサイトのカードとそろえる */}
            {now_year !== start_year && (
              <Text fontSize={'xs'} color={'fg.muted'} lineHeight={'1.2'}>{ start_year }年</Text>
            )}
            <HStack spacing={'1'}
                    align={'baseline'}
                    overflow={'hidden'}
                    whiteSpace={'nowrap'}
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
              <Text fontSize={'lg'} fontFamily={'date'} fontWeight={'extrabold'} lineHeight={'1.1'} letterSpacing={'tight'} color={'fg.default'} flexShrink={0}>
                { start_month }
                <Text as={'span'} fontFamily={'body'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
                { start_day }
              </Text>
              <Text fontSize={'xs'} color={'fg.muted'} minW={0} overflow={'hidden'} textOverflow={'ellipsis'}>
                {/* 曜日はサイトのカードと同じく括弧なしで、週末だけ色を付ける */}
                <DayOfWeek dayOfWeek={start_dow} /> { start_time }〜
              </Text>
            </HStack>
            <Text fontSize={'sm'} fontWeight={'bold'} color={'fg.primarySoft'} noOfLines={2}>
              { nextEvent.title }
            </Text>
          </Box>
        </HStack>
      </BannerLink>
      <Box position={'absolute'}
           inset={'0'}
           borderRadius={'md'}
           boxShadow={show_status_badge ? STATUS_BORDER_SHADOW : DEFAULT_BORDER_SHADOW}
           pointerEvents={'none'}
           />
      {show_status_badge && (
        <Badge position={'absolute'}
               top={'2'}
               left={'2'}
               pointerEvents={'none'}
               bg={'bg.impactSubtle'}
               color={'fg.impact'}
               border={'1px solid'}
               borderColor={'impact.500'}
               fontSize={'xs'}
               fontWeight={'bold'}
               >
          { is_ongoing ? '開催中' : '本日開催' }
        </Badge>
      )}
    </Box>
  );
}
