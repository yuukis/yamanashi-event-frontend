import { useEffect, useRef, useState } from 'react';
import { useParams } from "react-router-dom";
import { SiteHeader, SiteFooter, FooterLastModified } from '../components/Site';
import { useFixedHeaderBoundary, useIsHeadingStuck } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { EventListView, SkeletonEventListView } from '../components/EventListView';
import { ShareContextIconRow } from '../components/ShareButtons';
import { WidgetPartsSection } from '../components/WidgetPartsSection';
import type { WidgetDefinition } from '../components/WidgetPartsSection';
import { StructuredData } from '../components/StructuredData';
import { EmptyStateBox, SectionHeading, SectionToolbar, SurfaceCard } from '../components/PageLayout';
import '../style.css';
import {
  Container,
  Box,
  Stack,
  HStack,
  Wrap,
  WrapItem,
  Center,
  Grid,
  Heading,
  Text,
  Image,
  Button,
  Skeleton,
  Tag,
  usePrefersReducedMotion,
} from '@chakra-ui/react';
import { ChevronDownIcon, ChevronUpIcon, ExternalLinkIcon } from '@chakra-ui/icons';
import { FiCode, FiRss } from 'react-icons/fi';
import { People } from '@chakra-icons/bootstrap';
import { useEventsByTiming } from '../utils/eventTiming';
import { enrichEventsWithGroups, isVisibleEvent } from '../utils/eventGroups';
import { countKeywords } from '../utils/eventKeywords';
import { fetchGroup, fetchGroupEvents, fetchGroupStartYear } from '../utils/api';
import type { GroupEventsPage } from '../utils/api';
import { buildGroupPageUrl, buildGroupPagePath, buildGroupExternalLinks, buildGroupFeedUrl, buildGroupFeedTitle } from '../utils/groupPage';
import { buildGroupPageJsonLd } from '../utils/structuredData';
import { buildListWidgetPath, buildNextEventWidgetPath } from '../utils/widgetPaths';
import { sanitizeDescriptionHtml } from '../utils/descriptionHtml';
import { getEventDescriptionYear } from '../utils/eventDescriptionYear';
import { ANCHOR_NOT_RENDERED_EVENT, jumpToAnchorInPage, scrollToCurrentHash, settleAfterListRendered } from '../utils/hashScroll';
import { ANCHOR_SCROLL_MARGIN_TOP, CONTENT_MAX_W, SIDEBAR_GRID_COLUMNS } from '../utils/layout';
import type { ApiGroupDetail, EventWithGroup } from '../types/events';
import { useLogoBackground } from '../utils/logoBackground';
import { VOICE_HEADING_PROPS } from '../voiceText';

// 過去のイベントは新しい順(order=desc)にこの件数ずつAPIから取得する。
// 未来のイベントは通常この件数を大きく下回るため、1ページ目だけで
// 「今後の開催予定」を取りこぼす心配はない。
const GROUP_EVENTS_PAGE_SIZE = 20;
// 折りたたみ時に見せる説明文の高さ(fontSize sm × lineHeight 1.8 の約5行分)
const DESCRIPTION_COLLAPSED_MAX_H = '8em';
const BLOG_PARTS_ANCHOR_ID = 'blog-parts';
const FEATURED_KEYWORDS_LIMIT = 5;
const SOLID_LINK_PROPS = {
  bg: 'primary.900',
  color: 'white',
  _hover: { bg: 'primary.800' },
  _active: { bg: 'primary.900' },
} as const;
const UPCOMING_TITLE_ID = 'group-upcoming-title';
const PAST_TITLE_ID = 'group-past-title';

// x-total-pagesヘッダーが読める(=totalPagesが取得できた)場合はそれを
// 優先する。ヘッダーがブラウザから読めない状況(CORSのAccess-Control-
// Expose-Headers未設定等)でのみ、取得件数がページサイズと一致するかの
// ヒューリスティックにフォールバックする。fallbackPageはeventsPage.page
// が読めなかった場合に備えた呼び出し側の手元のページ番号。
function computeHasMorePastEvents(eventsPage: GroupEventsPage, fallbackPage: number): boolean {
  if (eventsPage.totalPages !== null) {
    return (eventsPage.page ?? fallbackPage) < eventsPage.totalPages;
  }
  return eventsPage.events.length >= GROUP_EVENTS_PAGE_SIZE;
}

function GroupStat({ label, value, unit, testId }: { label: string; value: number | string; unit: string; testId: string }) {
  return (
    <Box data-testid={testId} minW={'0'}>
      <Text fontSize={'xs'} color={'fg.subtle'} whiteSpace={'nowrap'}>{label}</Text>
      <Text fontSize={'sm'} color={'fg.secondary'} whiteSpace={'nowrap'}>
        <Text as={'span'} fontSize={'lg'} fontWeight={'bold'} mr={'1'}>{value}</Text>
        {unit}
      </Text>
    </Box>
  );
}

function GroupStatSkeleton({ label, testId }: { label: string; testId: string }) {
  return (
    <Box data-testid={testId} minW={'0'}>
      <Text fontSize={'xs'} color={'fg.subtle'} whiteSpace={'nowrap'}>{label}</Text>
      <Skeleton h={'1.25rem'} w={'2.5rem'} mt={'1'} />
    </Box>
  );
}

// lg 以上は本文の右に「コミュニティについて」と「フォロー・共有」を縦に
// 並べる。モバイルは説明を一覧より前に、フォロー・共有を最後に置く。
const GROUP_GRID_AREAS = {
  base: `"about" "main" "tools"`,
  lg: `"main about" "main tools"`,
};

function GroupLogoBox({ imageUrl, title }: { imageUrl?: string | null; title: string }) {
  // ロゴの外周の色で枠を塗り伸ばす。ロゴが無いときは人のアイコンを面の色の上に出す
  const logoBackground = useLogoBackground(imageUrl);
  return (
    <Center boxSize={{base: '16', md: '24'}}
            flexShrink={0}
            bg={imageUrl ? logoBackground : 'bg.surface'}
            border={'1px solid'}
            borderColor={'border.default'}
            borderRadius={'xl'}
            overflow={'hidden'}
            p={'1'}
            >
      {imageUrl ? (
        <Image src={imageUrl} boxSize={'100%'} fit={'contain'} alt={title} />
      ) : (
        <People boxSize={'8'} color={'fg.faint'} />
      )}
    </Center>
  );
}

function GroupProfileSkeleton() {
  return (
    <>
      <SurfaceCard mx={{base: '4', md: '0'}} data-testid={'group-detail-skeleton'}>
        <Stack direction={'row'} spacing={{base: '4', md: '5'}} align={'flex-start'}>
          <Skeleton boxSize={{base: '16', md: '24'}} borderRadius={'xl'} flexShrink={0} />
          <Stack flex={'1'} minW={'0'} spacing={'3'} pt={'1'}>
            <Skeleton h={{base: '1.5rem', md: '2rem'}} w={'70%'} borderRadius={'md'} />
            <Skeleton h={'1rem'} w={'50%'} borderRadius={'full'} />
            <Wrap spacing={'2'} pt={'1'}>
              <Skeleton h={'1.25rem'} w={'4.5rem'} borderRadius={'full'} />
              <Skeleton h={'1.25rem'} w={'3.75rem'} borderRadius={'full'} />
              <Skeleton h={'1.25rem'} w={'5rem'} borderRadius={'full'} />
            </Wrap>
          </Stack>
        </Stack>
        <Wrap mt={'4'} pt={'4'} borderTop={'1px solid'} borderColor={'border.subtle'} spacing={{base: '5', md: '8'}}>
          {['開催イベント', '活動開始', 'メンバー'].map((label) => (
            <Stack key={label} spacing={'2'} minW={'4.5rem'}>
              <Skeleton h={'0.75rem'} w={'3.75rem'} borderRadius={'full'} />
              <Skeleton h={'1.35rem'} w={'3rem'} borderRadius={'md'} />
            </Stack>
          ))}
        </Wrap>
      </SurfaceCard>
      <Grid templateColumns={SIDEBAR_GRID_COLUMNS}
            templateAreas={GROUP_GRID_AREAS}
            columnGap={'7'}
            rowGap={'4'}
            alignItems={'start'}
            mt={'4'}
            >
        <Box gridArea={'about'} px={{base: '4', md: '0'}} pt={{lg: '3'}}>
          <SurfaceCard data-testid={'group-detail-skeleton-about'}>
            <Skeleton h={'0.9rem'} w={'40%'} mb={'4'} borderRadius={'full'} />
            <Stack spacing={'3'}>
              <Skeleton h={'0.9rem'} w={'96%'} borderRadius={'full'} />
              <Skeleton h={'0.9rem'} w={'88%'} borderRadius={'full'} />
              <Skeleton h={'0.9rem'} w={'64%'} borderRadius={'full'} />
            </Stack>
            <Skeleton h={'2rem'} w={'100%'} mt={'5'} borderRadius={'md'} />
          </SurfaceCard>
        </Box>
        <Box gridArea={'main'} minW={0}>
          <Box h={'3.5rem'} />
          <SkeletonEventListView layout={'card'} />
        </Box>
      </Grid>
    </>
  );
}

// sanitizeDescriptionHtml が出力する許可タグと desc-hN(見出し由来の
// 段落)に対するスタイル。見出しは文字の大きさ・太さを変えるだけで、
// 文書のアウトラインには参加させない。
const DESCRIPTION_STYLES = {
  fontSize: 'sm',
  color: 'fg.secondary',
  lineHeight: '1.8',
  '& > :first-of-type': { marginTop: '0' },
  '& p': { marginBottom: '0.6em' },
  '& .desc-h1, & .desc-h2': { fontSize: 'md', fontWeight: 'bold', marginTop: '1em', marginBottom: '0.4em' },
  '& .desc-h3, & .desc-h4, & .desc-h5, & .desc-h6': { fontWeight: 'bold', marginTop: '1em', marginBottom: '0.4em' },
  '& a': { color: 'fg.primarySoft', textDecoration: 'underline' },
  '& ul, & ol': { paddingLeft: '1.6em', marginBottom: '0.6em' },
  '& table': { display: 'block', overflowX: 'auto', maxWidth: '100%', borderCollapse: 'collapse', marginBottom: '0.6em' },
  '& th, & td': { border: '1px solid', borderColor: 'border.default', padding: '0.25em 0.6em' },
  '& th': { bg: 'bg.subtle' },
  '& blockquote': { borderLeft: '3px solid', borderLeftColor: 'border.default', paddingLeft: '0.75em', color: 'fg.muted', marginBottom: '0.6em' },
  '& pre': { bg: 'bg.subtle', padding: '0.5em 0.75em', borderRadius: 'md', overflowX: 'auto', fontSize: 'xs', marginBottom: '0.6em' },
  '& code': { fontFamily: 'mono', fontSize: '0.9em', bg: 'bg.subtle', paddingX: '0.3em', borderRadius: 'sm' },
  '& hr': { marginY: '0.75em', borderColor: 'border.default' },
};

function CollapsibleDescription({ html }: { html: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) {
      return;
    }
    const check = () => {
      const fontSize = Number.parseFloat(window.getComputedStyle(el).fontSize) || 14;
      const collapsedHeight = fontSize * Number.parseFloat(DESCRIPTION_COLLAPSED_MAX_H);
      setContentHeight(el.scrollHeight);
      setHasOverflow(el.scrollHeight > collapsedHeight + 1);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [html]);

  if (!html) {
    return null;
  }

  return (
    <Box>
      <Box position={'relative'}>
        <Box ref={bodyRef}
             data-testid={'group-description'}
             maxH={isExpanded && contentHeight !== null ? `${contentHeight}px` : DESCRIPTION_COLLAPSED_MAX_H}
             overflow={'hidden'}
             transition={prefersReducedMotion ? 'none' : 'max-height 360ms cubic-bezier(0.22, 1, 0.36, 1)'}
             willChange={!prefersReducedMotion && hasOverflow ? 'max-height' : undefined}
             sx={DESCRIPTION_STYLES}
             dangerouslySetInnerHTML={{ __html: html }}
             />
        {hasOverflow && (
          <Box data-testid={'group-description-fade'}
               position={'absolute'}
               bottom={'0'}
               left={'0'}
               right={'0'}
               h={'3em'}
               // 載っているカード(bg.surface)の色に溶かす。white 固定だとダークで白い帯になる
               bgGradient={'linear(to-t, bg.surface, transparent)'}
               opacity={isExpanded ? 0 : 1}
               transition={prefersReducedMotion ? 'none' : 'opacity 180ms ease'}
               pointerEvents={'none'}
               aria-hidden
               />
        )}
      </Box>
      {(hasOverflow || isExpanded) && (
        <Button variant={'link'}
                size={'sm'}
                mt={'2'}
                fontWeight={'normal'}
                color={'fg.primarySoft'}
                rightIcon={isExpanded ? <ChevronUpIcon /> : <ChevronDownIcon />}
                aria-expanded={isExpanded}
                onClick={() => setIsExpanded(!isExpanded)}
                >
          {isExpanded ? '閉じる' : '続きを読む'}
        </Button>
      )}
    </Box>
  );
}

type GroupState = {
  isLoading: boolean;
  group: ApiGroupDetail | null;
  events: EventWithGroup[];
  // 特徴キーワードの元データ。最初に取得した1ページ目のイベントで
  // 固定し、「もっと見る」で過去イベントを継ぎ足しても再集計しない
  // (直近の活動傾向を示す指標として安定させる)。
  initialEvents: EventWithGroup[];
  lastModified: string | null;
  errorMessage: string;
  isNotFound: boolean;
  page: number;
  hasMorePastEvents: boolean;
  totalCount: number | null;
  isLoadingMorePastEvents: boolean;
  loadMorePastEventsErrorMessage: string;
};

function initialGroupState(): GroupState {
  return {
    isLoading: true,
    group: null,
    events: [],
    initialEvents: [],
    lastModified: null,
    errorMessage: '',
    isNotFound: false,
    page: 0,
    hasMorePastEvents: false,
    totalCount: null,
    isLoadingMorePastEvents: false,
    loadMorePastEventsErrorMessage: '',
  };
}

function extractErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

type StartYearSummaryState = {
  isLoading: boolean;
  year: number | null;
};

const IDLE_START_YEAR_SUMMARY: StartYearSummaryState = { isLoading: false, year: null };

function Group() {
  const { groupKey } = useParams();

  const [data, setData] = useState<GroupState>(initialGroupState);
  const [startYearSummary, setStartYearSummary] = useState<StartYearSummaryState>(IDLE_START_YEAR_SUMMARY);

  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();
  const { ref: upcomingHeadingRef, isStuck: isUpcomingHeadingStuck } = useIsHeadingStuck<HTMLDivElement>();
  const { ref: pastHeadingRef, isStuck: isPastHeadingStuck } = useIsHeadingStuck<HTMLDivElement>();

  useEffect(() => {
    setData(initialGroupState());
    setStartYearSummary(IDLE_START_YEAR_SUMMARY);

    if (!groupKey) {
      return;
    }

    let cancelled = false;
    const getData = async () => {
      try {
        const [group, eventsPage] = await Promise.all([
          fetchGroup(groupKey),
          fetchGroupEvents(groupKey, { perPage: GROUP_EVENTS_PAGE_SIZE, order: 'desc' }),
        ]);
        if (cancelled) {
          return;
        }
        const initialEvents = enrichEventsWithGroups(eventsPage.events, [group]).filter(isVisibleEvent);
        const hasMorePastEvents = computeHasMorePastEvents(eventsPage, 1);
        setData({
          ...initialGroupState(),
          isLoading: false,
          group,
          events: initialEvents,
          initialEvents,
          lastModified: eventsPage.lastModified,
          page: eventsPage.page ?? 1,
          hasMorePastEvents,
          totalCount: eventsPage.totalCount,
        });
        if (hasMorePastEvents) {
          setStartYearSummary({ isLoading: true, year: null });
          fetchGroupStartYear(groupKey)
            .then((year) => {
              if (!cancelled) {
                setStartYearSummary({ isLoading: false, year });
              }
            })
            .catch(() => {
              if (!cancelled) {
                setStartYearSummary({ isLoading: false, year: null });
              }
            });
        }
      } catch (err) {
        if (cancelled) {
          return;
        }
        const status = (err as { response?: { status?: number } })?.response?.status;
        const isNotFound = status === 404;
        setData({
          ...initialGroupState(),
          isLoading: false,
          errorMessage: isNotFound ? '' : extractErrorMessage(err),
          isNotFound,
        });
      }
    };
    getData();
    return () => {
      cancelled = true;
    };
  }, [groupKey]);

  const group = data.group;

  const groupWidgetDefinitions: WidgetDefinition[] = group ? [
    {
      key: 'events',
      title: 'イベント一覧',
      description: `${group.title} のイベント一覧をブログやWebサイトに埋め込めます。`,
      previewPath: buildListWidgetPath(group.key),
      embedPath: buildListWidgetPath(group.key),
      iframeTitle: `${group.title} イベント情報`,
      elementId: `yamanashi-hub-widget-events-${group.key}`,
    },
    {
      key: 'next-event',
      title: '次回イベント予定バナー',
      description: `${group.title} の次回のイベント予定を表示する小さなバナーです。`,
      previewPath: buildNextEventWidgetPath(group.key),
      embedPath: buildNextEventWidgetPath(group.key),
      iframeTitle: `${group.title} 次回イベント予定`,
      elementId: `yamanashi-hub-widget-next-event-${group.key}`,
      fixedHeight: '96px',
    },
  ] : [];

  // 共有リンク(#event-…)で開かれたとき、一覧が描画されてからそのイベントへ移動する。
  const isReady = !data.isLoading && !data.errorMessage && !data.isNotFound;
  useEffect(() => {
    if (isReady) {
      window.requestAnimationFrame(settleAfterListRendered);
    }
  }, [isReady]);

  // 素のアンカーリンク(#blog-parts への遷移)に任せると、大きくスクロール
  // した際に固定ヘッダーの自動非表示ロジックが働いてヘッダーが消え、
  // scrollMarginTop の前提が崩れて着地位置がずれる。ホームページの
  // アンカージャンプ(scrollToCurrentHash)と同じくsite-header-showを
  // 発火してヘッダー表示を保ちながらジャンプする。
  const handleBlogPartsClick = (e: React.MouseEvent) => {
    e.preventDefault();
    window.history.replaceState(window.history.state, '', `#${BLOG_PARTS_ANCHOR_ID}`);
    window.requestAnimationFrame(scrollToCurrentHash);
  };

  const handleLoadMorePastEvents = async () => {
    if (!groupKey || !group || data.isLoadingMorePastEvents || !data.hasMorePastEvents) {
      return;
    }

    setData((previous) => ({ ...previous, isLoadingMorePastEvents: true, loadMorePastEventsErrorMessage: '' }));

    const nextPage = data.page + 1;
    try {
      const eventsPage = await fetchGroupEvents(groupKey, { page: nextPage, perPage: GROUP_EVENTS_PAGE_SIZE, order: 'desc' });
      const newEvents = enrichEventsWithGroups(eventsPage.events, [group]).filter(isVisibleEvent);
      setData((previous) => ({
        ...previous,
        events: [...previous.events, ...newEvents],
        page: eventsPage.page ?? nextPage,
        hasMorePastEvents: computeHasMorePastEvents(eventsPage, nextPage),
        totalCount: eventsPage.totalCount ?? previous.totalCount,
        isLoadingMorePastEvents: false,
      }));
    } catch (err) {
      setData((previous) => ({
        ...previous,
        isLoadingMorePastEvents: false,
        loadMorePastEventsErrorMessage: extractErrorMessage(err),
      }));
    }
  };

  // 共有されたイベントがまだ読み込んでいない過去にあるときは、見つかるまで読み進める。
  const [pendingAnchorId, setPendingAnchorId] = useState<string | null>(null);
  useEffect(() => {
    const handleAnchorNotRendered = (event: Event) => setPendingAnchorId((event as CustomEvent<string>).detail);
    window.addEventListener(ANCHOR_NOT_RENDERED_EVENT, handleAnchorNotRendered);
    return () => window.removeEventListener(ANCHOR_NOT_RENDERED_EVENT, handleAnchorNotRendered);
  }, []);
  useEffect(() => {
    if (!pendingAnchorId || data.isLoading || data.isLoadingMorePastEvents) {
      return;
    }
    if (document.getElementById(pendingAnchorId)) {
      setPendingAnchorId(null);
      jumpToAnchorInPage(pendingAnchorId);
    } else if (data.hasMorePastEvents && !data.loadMorePastEventsErrorMessage) {
      void handleLoadMorePastEvents();
    } else {
      setPendingAnchorId(null);
    }
    // handleLoadMorePastEvents は描画ごとに作り直されるため依存に含めない。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAnchorId, data]);

  useEffect(() => {
    if (!group) {
      return;
    }
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.type = 'application/rss+xml';
    link.title = buildGroupFeedTitle(group.title);
    link.href = buildGroupFeedUrl(group.key);
    document.head.appendChild(link);
    return () => {
      document.head.removeChild(link);
    };
  }, [group]);

  const { futureEvents: upcomingEvents, pastEvents } = useEventsByTiming(data.events);
  // 開催イベント数はAPIの総件数ヘッダーが取得できればそれを、できなければ
  // 読み込み済み件数を使う。ヘッダーが読めず、かつまだ続きがある場合は
  // 「N件以上」として、まだ全体の数ではないことを示す。
  const eventCount = data.totalCount ?? data.events.length;
  const eventCountUnit = data.totalCount === null && data.hasMorePastEvents ? '件以上' : '件';
  // 活動開始年は「最も古いイベント」から求めるため、過去ページを
  // すべて読み込み終えるまでは不正確(実際より新しい年になる)。
  const firstEventYear = !data.hasMorePastEvents && data.events.length > 0
    ? Math.min(...data.events.map((event) => new Date(event.started_at).getFullYear()))
    : startYearSummary.year;
  const isFirstEventYearLoading = firstEventYear === null && startYearSummary.isLoading;
  const descriptionHtml = group?.description ? sanitizeDescriptionHtml(group.description) : '';
  const externalLinks = group ? buildGroupExternalLinks(group) : [];
  const hasDescription = descriptionHtml.length > 0;
  const hasAboutContent = hasDescription || externalLinks.length > 0;
  const featuredKeywords = countKeywords(data.initialEvents)
    .slice(0, FEATURED_KEYWORDS_LIMIT)
    .map(([keyword]) => keyword);

  document.title = group
    ? `${group.title} - 山梨のITコミュニティ | Yamanashi Developer Hub`
    : data.isNotFound
      ? 'コミュニティが見つかりません - Yamanashi Developer Hub'
      : 'コミュニティ - Yamanashi Developer Hub';

  const structuredData = group
    ? buildGroupPageJsonLd(group, [...upcomingEvents, ...pastEvents])
    : null;


  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'}>
      <StructuredData id={'structured-data-group'} data={structuredData} />
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W}
                      items={
                        group
                          ? [
                              { label: 'コミュニティ一覧', href: '/groups' },
                              { label: group.title, href: buildGroupPagePath(group.key) },
                            ]
                          : [{ label: 'コミュニティ一覧', href: '/groups' }]
                      }
                      />
      <Container maxW={CONTENT_MAX_W} w={'100%'} p={{base: '0', md: '4'}} pt={{base: '3', md: '4'}}>
        <Box ref={headerBoundaryRef} />
        {data.isLoading ? (
          <GroupProfileSkeleton />
        ) : data.isNotFound ? (
          <EmptyStateBox>
            <Stack alignItems={'center'} py={'4'} spacing={'4'}>
              <Text color={'fg.muted'}>コミュニティが見つかりませんでした</Text>
              <Button as={'a'} href={'/'} size={'sm'} colorScheme={'primary'} variant={'outline'}>
                トップページでイベントを見る
              </Button>
            </Stack>
          </EmptyStateBox>
        ) : data.errorMessage ? (
          <EmptyStateBox>
            <ErrorEventBody message={data.errorMessage} />
          </EmptyStateBox>
        ) : group && (
          <>
            <SurfaceCard as={'header'} mx={{base: '4', md: '0'}}>
              <Stack direction={'row'} spacing={{base: '4', md: '5'}} align={'flex-start'}>
                <GroupLogoBox imageUrl={group.image_url} title={group.title} />
                <Box minW={'0'} flex={'1'}>
                  <Heading as={'h1'} size={'lg'} color={'fg.default'} lineHeight={'short'}>
                    {group.title}
                  </Heading>
                  {group.sub_title && (
                    <Text fontSize={'sm'} color={'fg.muted'} mt={'1'}>
                      {group.sub_title}
                    </Text>
                  )}
                  {featuredKeywords.length > 0 && (
                    <Wrap data-testid={'group-featured-keywords'} spacing={'1.5'} mt={'3'} aria-label={'よく使われるキーワード'}>
                      {featuredKeywords.map((keyword) => (
                        <WrapItem key={keyword}>
                          <Tag size={'sm'}
                               borderRadius={'full'}
                               fontWeight={'normal'}
                               variant={'outline'}
                               color={'fg.secondary'}
                               bg={'bg.surface'}
                               boxShadow={'none'}
                               border={'1px solid'}
                               borderColor={'border.default'}
                               >
                            {keyword}
                          </Tag>
                        </WrapItem>
                      ))}
                    </Wrap>
                  )}
                </Box>
              </Stack>
              {(eventCount > 0 || firstEventYear || isFirstEventYearLoading || (group.member_users_count ?? 0) > 0) && (
                <Wrap mt={'4'} pt={'4'} borderTop={'1px solid'} borderColor={'border.subtle'} spacing={{base: '5', md: '8'}}>
                  {eventCount > 0 && (
                    <WrapItem>
                      <GroupStat label={'開催イベント'} value={eventCount} unit={eventCountUnit} testId={'group-stat-events'} />
                    </WrapItem>
                  )}
                  {firstEventYear ? (
                    <WrapItem>
                      <GroupStat label={'活動開始'} value={firstEventYear} unit={'年'} testId={'group-stat-since'} />
                    </WrapItem>
                  ) : isFirstEventYearLoading ? (
                    <WrapItem>
                      <GroupStatSkeleton label={'活動開始'} testId={'group-stat-since-loading'} />
                    </WrapItem>
                  ) : null}
                  {(group.member_users_count ?? 0) > 0 && (
                    <WrapItem>
                      <GroupStat label={'メンバー'} value={group.member_users_count!} unit={'人'} testId={'group-stat-members'} />
                    </WrapItem>
                  )}
                </Wrap>
              )}
            </SurfaceCard>

            <Grid templateColumns={SIDEBAR_GRID_COLUMNS}
                  templateAreas={GROUP_GRID_AREAS}
                  templateRows={{lg: 'auto 1fr'}}
                  columnGap={'7'}
                  rowGap={'4'}
                  alignItems={'start'}
                  mt={'4'}
                  >
              {hasAboutContent && (
                <Box gridArea={'about'} px={{base: '4', md: '0'}} pt={{lg: '3'}}>
                  <SurfaceCard as={'section'}
                               aria-labelledby={'group-about-title'}
                               data-testid={'group-about'}
                               data-has-description={hasDescription}
                               >
                    <Heading as={'h2'} id={'group-about-title'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'} mb={'3'}>
                      {hasDescription ? 'コミュニティについて' : 'リンク'}
                    </Heading>
                    {hasDescription && <CollapsibleDescription html={descriptionHtml} />}
                    {externalLinks.length > 0 && (
                      <Stack spacing={'2'} mt={hasDescription ? '4' : '0'}>
                        {externalLinks.map((link) => (
                          <Button key={link.id}
                                  as={'a'}
                                  href={link.url}
                                  target={'_blank'}
                                  rel={'noopener'}
                                  size={'sm'}
                                  variant={link.variant}
                                  colorScheme={'primary'}
                                  // 塗りのボタンはイベントページの主ボタンと同じ濃い青緑にする
                                  // (colorScheme の primary.500 に白文字ではコントラストが足りない)
                                  {...(link.variant === 'solid' ? SOLID_LINK_PROPS : {})}
                                  fontWeight={link.fontWeight}
                                  justifyContent={'space-between'}
                                  rightIcon={<ExternalLinkIcon />}
                                  >
                            {link.label}
                          </Button>
                        ))}
                      </Stack>
                    )}
                  </SurfaceCard>
                </Box>
              )}

              <Box gridArea={'tools'} px={{base: '4', md: '0'}}>
                <SurfaceCard as={'section'} aria-labelledby={'group-tools-title'}>
                  <Heading as={'h2'} id={'group-tools-title'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'} mb={'3'}>
                    フォロー・共有
                  </Heading>
                  <Wrap spacing={'2'}>
                    <WrapItem>
                      <Button as={'a'}
                              href={buildGroupFeedUrl(group.key)}
                              target={'_blank'}
                              rel={'noopener'}
                              size={'sm'}
                              variant={'outline'}
                              fontWeight={'normal'}
                              leftIcon={<FiRss color={'#f26522'} />}
                              >
                        RSS
                      </Button>
                    </WrapItem>
                    <WrapItem>
                      <Button as={'a'}
                              href={`#${BLOG_PARTS_ANCHOR_ID}`}
                              onClick={handleBlogPartsClick}
                              size={'sm'}
                              variant={'outline'}
                              fontWeight={'normal'}
                              leftIcon={<FiCode />}
                              >
                        ブログパーツ
                      </Button>
                    </WrapItem>
                  </Wrap>
                  <HStack spacing={'2'} mt={'3'}>
                    <Text fontSize={'xs'} color={'fg.muted'}>このページをシェア</Text>
                    <ShareContextIconRow ctx={{
                                           title: `${group.title} - 山梨のITコミュニティ | Yamanashi Developer Hub`,
                                           url: buildGroupPageUrl(group.key),
                                         }}
                                         nativeShareLabel={'このページを共有'}
                                         />
                  </HStack>
                </SurfaceCard>
              </Box>

              <Box as={'main'} gridArea={'main'} minW={0}>
                <Box as={'section'} aria-labelledby={UPCOMING_TITLE_ID}>
                  <SectionToolbar ref={upcomingHeadingRef} isStuck={isUpcomingHeadingStuck}>
                    <SectionHeading id={UPCOMING_TITLE_ID} size={'md'} count={upcomingEvents.length}>
                      今後の開催予定
                    </SectionHeading>
                  </SectionToolbar>
                  {upcomingEvents.length === 0 ? (
                    <EmptyStateBox>
                      <Text fontSize={'sm'} color={'fg.muted'}>
                        現在予定されているイベントはありません。
                      </Text>
                    </EmptyStateBox>
                  ) : (
                    <EventListView items={upcomingEvents.map((event) => ({
                                     event,
                                     summaryDescriptionYear: getEventDescriptionYear(event),
                                   }))}
                                   layout={'card'}
                                   enableSummarizer
                                   showGroupName={false}
                                   />
                  )}
                </Box>

                <Box as={'section'} aria-labelledby={PAST_TITLE_ID} mt={'8'}>
                  <SectionToolbar ref={pastHeadingRef} isStuck={isPastHeadingStuck}>
                    <SectionHeading id={PAST_TITLE_ID} size={'md'}>
                      過去のイベント
                    </SectionHeading>
                  </SectionToolbar>
                  {pastEvents.length === 0 ? (
                    <EmptyStateBox>
                      <Text fontSize={'sm'} color={'fg.muted'}>イベントはありません</Text>
                    </EmptyStateBox>
                  ) : (
                    <EventListView items={pastEvents.map((event) => ({
                                     event,
                                     summaryDescriptionYear: getEventDescriptionYear(event),
                                   }))}
                                   layout={'row'}
                                   enableSummarizer
                                   showGroupName={false}
                                   />
                  )}
                  {data.hasMorePastEvents && (
                    <Box px={{base: '4', md: '0'}} mt={'4'}>
                      <Button size={'sm'}
                              variant={'outline'}
                              bg={'bg.surface'}
                              borderRadius={'full'}
                              fontWeight={'normal'}
                              w={'full'}
                              onClick={handleLoadMorePastEvents}
                              isLoading={data.isLoadingMorePastEvents}
                              loadingText={'読み込み中…'}
                              >
                        過去のイベントをもっと見る
                      </Button>
                      {data.loadMorePastEventsErrorMessage && (
                        <Text fontSize={'xs'} color={'fg.impact'} mt={'2'} textAlign={'center'}>
                          読み込みに失敗しました({data.loadMorePastEventsErrorMessage})
                        </Text>
                      )}
                    </Box>
                  )}
                  {data.lastModified && (
                    <Box mt={'4'} px={{base: '4', md: '0'}}>
                      <FooterLastModified lastModified={data.lastModified} />
                    </Box>
                  )}
                </Box>

                <SurfaceCard id={BLOG_PARTS_ANCHOR_ID}
                             as={'section'}
                             mx={{base: '4', md: '0'}}
                             mt={'8'}
                             scrollMarginTop={ANCHOR_SCROLL_MARGIN_TOP}
                             >
                  <WidgetPartsSection widgets={groupWidgetDefinitions} columns={{base: 1, sm: 2}} />
                </SurfaceCard>
              </Box>
            </Grid>
          </>
        )}
        <SiteFooter />
      </Container>
    </Box>
  );
}

export default Group;
