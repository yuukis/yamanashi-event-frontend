import { Fragment, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Box, Button, Container, Flex, Grid, Heading, SkeletonText, Skeleton, Stack, Text } from '@chakra-ui/react';
import { SiteHeader, SiteFooter } from '../components/Site';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { SurfaceCard } from '../components/PageLayout';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { EventImage } from '../components/EventImage';
import { SkeletonEventListRows } from '../components/EventListCard';
import { EventListView } from '../components/EventListView';
import { EventDetailAbout, EventDetailActions, EventDetailInfo, EventDetailLinks, EventShareAction } from '../components/EventDetailParts';
import { useEventBodyData } from '../components/useEventBodyData';
import '../style.css';
import { fetchEvent, fetchGroupEvents, fetchGroups } from '../utils/api';
import { getEventStatusText } from '../utils/eventDetail';
import { enrichEventsWithGroups, isFutureEvent, isVisibleEvent } from '../utils/eventGroups';
import { getEventUidFromKey } from '../utils/eventPage';
import { sortByStartedAtAsc, sortByStartedAtDesc } from '../utils/eventSort';
import { useFixedHeaderBoundary } from '../utils/headerHooks';
import { CONTENT_MAX_W } from '../utils/layout';
import { splitTitlePhrases } from '../utils/titlePhrases';
import type { ApiEvent, ApiGroup, EventWithGroup } from '../types/events';

const OTHER_EVENTS_COUNT = 3;
const OTHER_EVENTS_FETCH_COUNT = 20;

// 説明文は、年を指定しないと最近のイベントのものしか取得できない
function getDescriptionYear(event: ApiEvent): number {
  return Number(event.started_at.slice(0, 4));
}

function EventArticle({ event }: { event: EventWithGroup }) {
  const d = useEventBodyData({ event, enableSummarizer: true, summaryDescriptionYear: getDescriptionYear(event) });
  const [isImageFailed, setIsImageFailed] = useState(false);
  const hasImage = Boolean(event.image_url) && !isImageFailed;
  // 2列のとき、画像があると左の列だけが長くなるため、リンクは右の列に置いて高さをそろえる
  const isLinksInMain = d.isDesktopScreenSize && hasImage;
  const links = (
    <Box mt={isLinksInMain ? '5' : '3'} pt={'1'} borderTop={'1px solid'} borderColor={'border.default'}>
      <EventDetailLinks d={d} />
    </Box>
  );

  return (
    // overflow: hidden にすると、下に固定したボタンが効かなくなる。画像の角は画像の側で丸める
    <SurfaceCard as={'article'} p={'0'}>
      <Grid templateColumns={{ base: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' }}
            templateRows={{ md: 'auto 1fr' }}
            templateAreas={{
              base: hasImage ? '"image" "main" "about"' : '"main" "about"',
              md: hasImage ? '"image main" "about main"' : '"main about" "main about"',
            }}
            columnGap={{ md: '7', lg: '9' }}
            rowGap={{ base: '5', md: '6' }}
            p={{ base: '0', md: '6', lg: '8' }}
            >
        {hasImage && (
          <Box gridArea={'image'}
               position={'relative'}
               w={'100%'}
               sx={{ aspectRatio: '16 / 9' }}
               overflow={'hidden'}
               borderTopRadius={{ base: 'xl', md: 'lg' }}
               borderBottomRadius={{ base: '0', md: 'lg' }}
               bg={'bg.muted'}
               >
            <EventImage src={event.image_url!} onError={() => setIsImageFailed(true)} />
          </Box>
        )}
        <Box gridArea={'main'} px={{ base: '5', md: '0' }} pt={{ base: hasImage ? '0' : '4', md: '0' }}>
          <Flex align={'center'} justify={'space-between'} mr={'-2'}>
            <Text fontSize={'sm'} color={d.is_cancelled ? 'fg.impact' : 'fg.muted'} fontWeight={d.is_cancelled ? 'bold' : undefined}>
              {getEventStatusText(d)}
            </Text>
            <EventShareAction d={d} />
          </Flex>
          <Heading as={'h1'} fontSize={'2xl'} lineHeight={'1.4'} color={'fg.default'} wordBreak={'keep-all'} overflowWrap={'anywhere'}>
            {splitTitlePhrases(d.title).map((phrase, index) => <Fragment key={index}>{phrase}<wbr /></Fragment>)}
          </Heading>
          {d.sub_title && <Text mt={'1'} fontSize={'15px'} color={'fg.muted'}>{d.sub_title}</Text>}
          <Box mt={'5'}>
            <EventDetailInfo d={d} />
          </Box>
          {d.isDesktopScreenSize && (
            <Box mt={'6'}>
              <EventDetailActions d={d} />
            </Box>
          )}
          {isLinksInMain && links}
        </Box>
        <Box gridArea={'about'}
             mx={{ base: '5', md: '0' }}
             pt={{ base: '4', md: '0' }}
             pb={{ base: '4', md: '0' }}
             borderTop={{ base: '1px solid', md: 'none' }}
             borderColor={{ base: 'border.default' }}
             >
          <EventDetailAbout d={d} headingAs={'h2'} />
          {!isLinksInMain && links}
        </Box>
      </Grid>
      {!d.isDesktopScreenSize && (
        // スマホでは、開いてすぐ主催者のページへ行けるよう、イベントの内容を見ている間は画面の下に固定する
        <Box position={'sticky'}
             bottom={'0'}
             zIndex={'docked'}
             px={'5'}
             pt={'3'}
             pb={'calc(0.75rem + env(safe-area-inset-bottom))'}
             bg={'bg.surface'}
             borderTop={'1px solid'}
             borderColor={'border.default'}
             borderBottomRadius={'xl'}
             >
          <EventDetailActions d={d} />
        </Box>
      )}
    </SurfaceCard>
  );
}

// これから開催されるものを近い順に、足りなければ最近終わったものを出す
function pickOtherEvents(events: EventWithGroup[], uid: string): EventWithGroup[] {
  const now = new Date();
  const others = events.filter((event) => event.uid !== uid && isVisibleEvent(event));
  const upcoming = others.filter((event) => isFutureEvent(event, now)).sort(sortByStartedAtAsc);
  const past = others.filter((event) => !isFutureEvent(event, now)).sort(sortByStartedAtDesc);
  return [...upcoming, ...past].slice(0, OTHER_EVENTS_COUNT);
}

// groups が null の間は、コミュニティの情報を取得中
function OtherEvents({ event, groups }: { event: EventWithGroup; groups: ApiGroup[] | null }) {
  // null: 取得中
  const [others, setOthers] = useState<EventWithGroup[] | null>(null);
  const groupKey = event.is_registered_group ? event.group_key : null;
  const isPending = groups === null && Boolean(event.group_key);

  useEffect(() => {
    if (!groupKey || !groups) {
      return;
    }
    let isCancelled = false;
    fetchGroupEvents(groupKey, { perPage: OTHER_EVENTS_FETCH_COUNT, order: 'desc' })
      .then(({ events }) => {
        if (!isCancelled) {
          setOthers(pickOtherEvents(enrichEventsWithGroups(events, groups), event.uid));
        }
      })
      // おまけの一覧なので、取得できなければ出さないだけにする
      .catch(() => {
        if (!isCancelled) {
          setOthers([]);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [groupKey, groups, event.uid]);

  if (!isPending && (!groupKey || others?.length === 0)) {
    return null;
  }
  return (
    <Box as={'section'} aria-labelledby={'other-events'} mx={{ base: '-4', md: '0' }}>
      <Heading as={'h2'} id={'other-events'} size={'md'} color={'fg.default'} mb={'3'} px={{ base: '4', md: '0' }}>
        {event.group_name}のほかのイベント
      </Heading>
      {others ? (
        <EventListView layout={'row'}
                       items={others.map((other) => ({ event: other, summaryDescriptionYear: getDescriptionYear(other) }))}
                       enableSummarizer
                       showGroupName={false}
                       />
      ) : (
        // 一覧があとから入って、下のボタンの位置が動かないよう、場所を空けておく
        <Box mx={{ base: '4', md: '0' }}>
          <SkeletonEventListRows count={OTHER_EVENTS_COUNT} />
        </Box>
      )}
    </Box>
  );
}

function EventSkeleton() {
  return (
    <SurfaceCard aria-label={'イベントを読み込んでいます'} role={'status'}>
      <Skeleton h={'12rem'} borderRadius={'lg'} />
      <SkeletonText mt={'6'} noOfLines={6} spacing={'4'} skeletonHeight={'4'} />
    </SurfaceCard>
  );
}

function NotFound() {
  return (
    <SurfaceCard textAlign={'center'} py={'10'}>
      <Heading as={'h1'} size={'md'} color={'fg.default'}>イベントが見つかりませんでした</Heading>
      <Text mt={'2'} fontSize={'sm'} color={'fg.muted'}>URLが間違っているか、掲載が取り下げられた可能性があります。</Text>
    </SurfaceCard>
  );
}

type EventState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; event: ApiEvent };

function Event() {
  const { eventKey = '' } = useParams();
  const uid = getEventUidFromKey(eventKey);
  const [state, setState] = useState<EventState>({ status: 'loading' });
  // null: 取得中
  const [groups, setGroups] = useState<ApiGroup[] | null>(null);
  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();

  useEffect(() => {
    if (!uid) {
      setState({ status: 'not-found' });
      return;
    }
    let isCancelled = false;
    setState({ status: 'loading' });
    fetchEvent(uid)
      .then((event) => {
        if (!isCancelled) {
          setState(event ? { status: 'ready', event } : { status: 'not-found' });
        }
      })
      .catch((err: unknown) => {
        if (!isCancelled) {
          setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [uid]);

  // コミュニティの情報(ロゴなど)は、遅れたり取得できなかったりしてもイベントは見せる
  useEffect(() => {
    let isCancelled = false;
    fetchGroups()
      .catch(() => [])
      .then((fetched) => {
        if (!isCancelled) {
          setGroups(fetched);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  const event = useMemo(
    () => (state.status === 'ready' ? enrichEventsWithGroups([state.event], groups ?? [])[0] : null),
    [state, groups],
  );

  const title = state.status === 'ready' ? state.event.title : null;
  useEffect(() => {
    document.title = title ? `${title} - Yamanashi Developer Hub` : 'Yamanashi Developer Hub';
  }, [title]);

  return (
    <Box bg={'bg.page'} w={'100vw'} minH={'100vh'} isolation={'isolate'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: title ?? 'イベント', href: `/event/${eventKey}` }]} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        <Box ref={headerBoundaryRef} />
        <Stack as={'main'} spacing={'8'}>
          {state.status === 'loading' && <EventSkeleton />}
          {state.status === 'not-found' && <NotFound />}
          {state.status === 'error' && <ErrorEventBody message={state.message} />}
          {event && (
            <>
              <EventArticle key={event.uid} event={event} />
              <OtherEvents event={event} groups={groups} />
            </>
          )}
          {state.status !== 'loading' && (
            <Button as={'a'} href={'/'} variant={'outline'} h={'12'} px={'10'} alignSelf={{ md: 'center' }} borderRadius={'full'} color={'fg.primary'} borderColor={'fg.primary'} bg={'bg.surface'} textDecoration={'none'}>
              山梨のこれからのイベントを見る
            </Button>
          )}
        </Stack>
        <SiteFooter />
      </Container>
    </Box>
  );
}

export default Event;
