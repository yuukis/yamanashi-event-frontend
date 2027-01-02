import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Box, Button, Container, Flex, Grid, Heading, SkeletonText, Skeleton, Stack, Text } from '@chakra-ui/react';
import { SiteHeader, SiteFooter, FooterLastModified } from '../components/Site';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { EventImage, EventImageFrame } from '../components/EventImage';
import { CommunityShelf, CommunityShelfSkeleton } from '../components/CommunityShelf';
import { EventDetailAbout, EventDetailActions, EventDetailInfo, EventDetailLinks, EventKeywords, EventShareAction, EventStatusBadge } from '../components/EventDetailParts';
import { useEventBodyData } from '../components/useEventBodyData';
import '../style.css';
import { fetchEvent, fetchGroupEvents, fetchGroups, GROUPS_SUMMARY_FIELDS } from '../utils/api';
import { enrichEventsWithGroups, isVisibleEvent } from '../utils/eventGroups';
import { activityWindowStart, buildEventPageShelf, type CommunityShelf as CommunityShelfData } from '../utils/communityDirectory';
import { getNow } from '../utils/nowTicker';
import { getEventUidFromKey } from '../utils/eventPage';
import { getEventDescriptionYear } from '../utils/eventDescriptionYear';
import { useFixedHeaderBoundary } from '../utils/headerHooks';
import { CONTENT_MAX_W } from '../utils/layout';
import { splitTitlePhrases } from '../utils/titlePhrases';
import type { ApiEvent, ApiGroup, EventWithGroup } from '../types/events';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { REGION_NAME, SITE_NAME } from '../utils/site';
import { endFirstPageForMetrics, metricSurfaceProps, sendEventViewMetric } from '../utils/metrics';

const SHELF_FETCH_PER_PAGE = 50;
const SHELF_FETCH_MAX_PAGES = 3;

// 説明文は、年を指定しないと最近のイベントのものしか取得できない
function EventArticle({ event }: { event: EventWithGroup }) {
  const d = useEventBodyData({ event, enableSummarizer: true, summaryDescriptionYear: getEventDescriptionYear(event) });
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
    // 本文はカードで囲まず、ページの主役の帯(EventBand)にのせる。
    // スマホでは下に固定する申し込み欄が帯の終わりになるので、下の余白はその有無と同じ判定で決める
    <Box as={'article'} pb={d.isDesktopScreenSize ? '8' : '0'} {...metricSurfaceProps('event', event)}>
      <Grid templateColumns={{ base: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' }}
            templateRows={{ md: 'auto 1fr' }}
            templateAreas={{
              base: hasImage ? '"image" "main" "about"' : '"main" "about"',
              md: hasImage ? '"image main" "about main"' : '"main about" "main about"',
            }}
            columnGap={{ md: '7', lg: '9' }}
            rowGap={{ base: '5', md: '6' }}
            >
        {hasImage && (
          <EventImageFrame href={d.event_url}
                           gridArea={'image'}
                           w={'100%'}
                           sx={{ aspectRatio: '16 / 9' }}
                           borderRadius={'lg'}
                           >
            <EventImage src={event.image_url!} onError={() => setIsImageFailed(true)} />
          </EventImageFrame>
        )}
        <Box gridArea={'main'}>
          <Flex align={'center'} justify={'space-between'} mr={'-2'}>
            <EventStatusBadge d={d} />
            <EventShareAction d={d} />
          </Flex>
          {/* 淡い地の囲みに目を取られないよう、題名とキャッチフレーズの塊は上下を広めに空けて目立たせる */}
          <Heading as={'h1'} mt={{ base: '2', md: '3' }} fontSize={'2xl'} lineHeight={'1.4'} color={'fg.default'} wordBreak={'keep-all'} overflowWrap={'anywhere'}>
            {splitTitlePhrases(d.title).map((phrase, index) => <Fragment key={index}>{phrase}<wbr /></Fragment>)}
          </Heading>
          {d.sub_title && <Text mt={'1'} fontSize={'15px'} color={'fg.muted'}>{d.sub_title}</Text>}
          {d.keywords.length > 0 && (
            <Box mt={'3'}>
              <EventKeywords d={d} />
            </Box>
          )}
          {/* 申し込みに要る情報(日時・場所・主催・人数)と申し込みボタンを、淡い地でひとまとめにする */}
          <Box mt={{ base: '6', md: '8' }} bg={'bg.tint'} borderRadius={'xl'} px={{ base: '4', md: '5' }} py={{ base: '4', md: '5' }}>
            <EventDetailInfo d={d} />
            {d.isDesktopScreenSize && (
              <Box mt={'5'}>
                <EventDetailActions d={d} isOnTint />
              </Box>
            )}
          </Box>
          {isLinksInMain && links}
        </Box>
        {/* スマホで上に来る要点の囲みの端がそのまま区切りになるので、線は引かず余白だけで分ける */}
        <Box gridArea={'about'} pt={{ base: '3', md: '0' }}>
          <EventDetailAbout d={d} headingAs={'h2'} />
          {!isLinksInMain && links}
        </Box>
      </Grid>
      {!d.isDesktopScreenSize && (
        // スマホでは、開いてすぐ主催者のページへ行けるよう、イベントの内容を見ている間は画面の下に固定する。
        // 帯と同じ白で、画面の端から端まで敷く
        <Box position={'sticky'}
             bottom={'0'}
             zIndex={'docked'}
             mt={'4'}
             mx={'-4'}
             px={'4'}
             pt={'3'}
             pb={'calc(0.75rem + env(safe-area-inset-bottom))'}
             bg={'bg.surface'}
             borderTop={'1px solid'}
             borderColor={'border.default'}
             >
          <EventDetailActions d={d} />
        </Box>
      )}
    </Box>
  );
}

// 草には直近12か月分が要るので、そこまで遡るか最後のページに着くまで取る。
// 開催の多いコミュニティでも取りすぎないよう、ページ数には上限を置く。
async function fetchShelfEvents(groupKey: string, now: Date): Promise<ApiEvent[]> {
  const windowStart = activityWindowStart(now).getTime();
  const events: ApiEvent[] = [];
  for (let page = 1; page <= SHELF_FETCH_MAX_PAGES; page++) {
    const result = await fetchGroupEvents(groupKey, { perPage: SHELF_FETCH_PER_PAGE, order: 'desc', page });
    events.push(...result.events);
    const oldest = result.events[result.events.length - 1];
    const isLastPage = result.events.length < SHELF_FETCH_PER_PAGE || (result.totalPages !== null && page >= result.totalPages);
    if (isLastPage || !oldest || new Date(oldest.started_at).getTime() < windowStart) {
      break;
    }
  }
  return events;
}

type ShelfState = { status: 'loading' } | { status: 'ready'; shelf: CommunityShelfData | null };

// 主催コミュニティの棚。コミュニティ一覧と同じ見せ方で、表示中のイベントは外して並べる。
// groups が null の間は、コミュニティの情報を取得中
function HostCommunity({ event, groups }: { event: EventWithGroup; groups: ApiGroup[] | null }) {
  const [state, setState] = useState<ShelfState>({ status: 'loading' });
  const groupKey = event.is_registered_group ? event.group_key : null;
  const group = groupKey ? groups?.find((candidate) => candidate.key === groupKey) ?? null : null;
  const isPending = groups === null && Boolean(event.group_key);
  const [now] = useState(getNow);

  useEffect(() => {
    if (!group) {
      return;
    }
    let isCancelled = false;
    setState({ status: 'loading' });
    fetchShelfEvents(group.key, now)
      .then((events) => {
        if (!isCancelled) {
          const shelf = buildEventPageShelf(group, events.filter(isVisibleEvent), now, event.uid);
          setState({ status: 'ready', shelf: shelf.shelfEvents.length > 0 ? shelf : null });
        }
      })
      // おまけの一覧なので、取得できなければ出さないだけにする
      .catch(() => {
        if (!isCancelled) {
          setState({ status: 'ready', shelf: null });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [group, now, event.uid]);

  if (!isPending && (!group || (state.status === 'ready' && !state.shelf))) {
    return null;
  }
  return (
    <Box as={'section'} aria-labelledby={'host-community'}>
      <Heading as={'h2'} id={'host-community'} size={'md'} {...VOICE_HEADING_PROPS} color={'fg.default'} mb={'3'}>
        主催コミュニティ
      </Heading>
      {state.status === 'ready' && state.shelf ? (
        <CommunityShelf shelf={state.shelf} now={now} eventsLabel={`${state.shelf.group.title}のほかのイベント`} />
      ) : (
        // 棚があとから入って、下のボタンの位置が動かないよう、場所を空けておく
        <CommunityShelfSkeleton />
      )}
    </Box>
  );
}

// イベントのページの主役(本文)をのせる帯。カードではなく、画面の端から端まで白い面を敷いて
// ページを上下に分ける(角を丸めず端まで敷くので、押せるカードとは見た目で区別がつく)。
// 帯の中がこのイベントの話、帯の下(主催コミュニティ)がまわりの話になる。
// 白いヘッダーとのあいだに地の色の細い段が残らないよう、パンくずも帯の中に入れる
function EventBand({ breadcrumb, children }: { breadcrumb: ReactNode; children: ReactNode }) {
  return (
    <Box bg={'bg.surface'} borderBottom={'1px solid'} borderColor={'border.default'}>
      {breadcrumb}
      {/* 下の余白は中身の側で取る(スマホで下に固定する申し込み欄があるかどうかで変わるため) */}
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '4', md: '5' }}>
        {children}
      </Container>
    </Box>
  );
}

function EventSkeleton() {
  return (
    <Box aria-label={'イベントを読み込んでいます'} role={'status'} pb={{ base: '5', md: '8' }}>
      <Grid templateColumns={{ base: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' }} columnGap={{ md: '7', lg: '9' }} rowGap={'5'}>
        <Skeleton sx={{ aspectRatio: '16 / 9' }} borderRadius={'lg'} />
        <Box>
          <SkeletonText noOfLines={2} spacing={'3'} skeletonHeight={'6'} />
          <Skeleton mt={'5'} h={'12rem'} borderRadius={'xl'} />
        </Box>
      </Grid>
    </Box>
  );
}

function NotFound() {
  return (
    // ふだんイベントの本文が出る場所が空いていることを表すので、EmptyStateBox と同じく
    // 白い地を敷かない点線の枠で囲む
    <Box border={'1px dashed'} borderColor={'border.strong'} borderRadius={'xl'} textAlign={'center'} py={'10'} px={'4'}>
      <Heading as={'h1'} size={'md'} {...VOICE_HEADING_PROPS} color={'fg.default'}>イベントが見つかりませんでした</Heading>
      <Text mt={'2'} fontSize={'sm'} color={'fg.muted'}>URLが間違っているか、掲載が取り下げられた可能性があります。</Text>
    </Box>
  );
}

type EventState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; event: ApiEvent; lastModified: string | null };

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
      .then((found) => {
        if (!isCancelled) {
          setState(found ? { status: 'ready', ...found } : { status: 'not-found' });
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
    fetchGroups(GROUPS_SUMMARY_FIELDS)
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

  // 表示したイベントごとに1回数える(説明やコミュニティの情報が後から届いても数え直さない)。
  // 来かたは直前のページで分ける(getEventViewSource)。直前のページが分かるのは、画面を読み込んで
  // 最初のページだけなので、それを見分ける。react-router は最初の画面の location.key を 'default' にする
  const location = useLocation();
  // 表示したときの値で決め、あとから書き換えない(読み込み中に URL の引数を消すなどで key が変わっても、
  // 最初のページのまま)。別のイベントへ移ったときは、下の endFirstPageForMetrics で最初のページを終える
  const isFirstPageRef = useRef(location.key === 'default');
  const viewedUid = state.status === 'ready' ? state.event.uid : null;
  useEffect(() => {
    if (viewedUid) {
      sendEventViewMetric({ uid: viewedUid }, isFirstPageRef.current);
    }
  }, [viewedUid]);
  // ページを離れたら(別のイベントへ移ったときも)、読み込みが終わる前でも最初のページは終わりにする
  useEffect(() => endFirstPageForMetrics, [uid]);

  const title = state.status === 'ready' ? state.event.title : null;
  useEffect(() => {
    document.title = title ? `${title} - ${SITE_NAME}` : SITE_NAME;
  }, [title]);

  // 読み込み中とイベントがあるときは、本文を帯にのせる(見つからない・エラーのときは帯なし)
  const hasBand = state.status === 'loading' || Boolean(event);
  const breadcrumb = <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: title ?? 'イベント', href: `/event/${eventKey}` }]} />;

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      {!hasBand && breadcrumb}
      <Box ref={headerBoundaryRef} />
      <Box as={'main'} mt={hasBand ? '0' : { base: '3', md: '4' }}>
        {state.status === 'loading' && <EventBand breadcrumb={breadcrumb}><EventSkeleton /></EventBand>}
        {event && <EventBand breadcrumb={breadcrumb}><EventArticle key={event.uid} event={event} /></EventBand>}
        <Container maxW={CONTENT_MAX_W} px={'4'} pt={hasBand ? '8' : '0'}>
        <Stack spacing={'8'}>
          {state.status === 'not-found' && <NotFound />}
          {state.status === 'error' && <ErrorEventBody message={state.message} />}
          {event && <HostCommunity event={event} groups={groups} />}
          {state.status !== 'loading' && (
            <Button as={'a'} href={'/'} variant={'guide'} h={'12'} px={'10'} alignSelf={{ md: 'center' }} textDecoration={'none'}>
              {REGION_NAME}のこれからのイベントを見る
            </Button>
          )}
          {state.status === 'ready' && state.lastModified && (
            <FooterLastModified lastModified={state.lastModified} />
          )}
        </Stack>
        </Container>
      </Box>
      <SiteFooter />
    </Box>
  );
}

export default Event;
