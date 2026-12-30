import { useEffect, useState } from 'react';
import { useParams } from "react-router-dom";
import { SiteHeader, SiteFooter, FooterLastModified } from '../components/Site';
import { useFixedHeaderBoundary, useIsHeadingStuck, useStickyColumnTop } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { EventListView, SkeletonEventListView } from '../components/EventListView';
import { ShareContextIconRow } from '../components/ShareButtons';
import { ShareCardPreview } from '../components/ShareCardPreview';
import { WidgetPartsSection } from '../components/WidgetPartsSection';
import type { WidgetDefinition } from '../components/WidgetPartsSection';
import { StructuredData } from '../components/StructuredData';
import { EmptyStateBox, SectionHeading, SectionToolbar } from '../components/PageLayout';
import '../style.css';
import {
  Container,
  Box,
  Stack,
  HStack,
  Wrap,
  WrapItem,
  Grid,
  Heading,
  Text,
  Button,
  Skeleton,
  Tag,
} from '@chakra-ui/react';
import { ExternalLinkIcon } from '@chakra-ui/icons';
import { FiCode, FiRss } from 'react-icons/fi';
import { useEventsByTiming } from '../utils/eventTiming';
import { enrichEventsWithGroups, isVisibleEvent } from '../utils/eventGroups';
import { countKeywords } from '../utils/eventKeywords';
import { fetchGroup, fetchGroupEvents, fetchGroupStartYear } from '../utils/api';
import type { GroupEventsPage } from '../utils/api';
import { buildGroupPageUrl, buildGroupPagePath, buildGroupExternalLinks, buildGroupFeedUrl, buildGroupFeedTitle } from '../utils/groupPage';
import { getGroupEventReports } from '../utils/eventReports';
import { buildGroupPageJsonLd } from '../utils/structuredData';
import { buildListWidgetPath, buildNextEventWidgetPath } from '../utils/widgetPaths';
import { getEventDescriptionYear } from '../utils/eventDescriptionYear';
import { ANCHOR_NOT_RENDERED_EVENT, jumpToAnchorInPage, scrollToCurrentHash, settleAfterListRendered } from '../utils/hashScroll';
import { ANCHOR_SCROLL_MARGIN_TOP, CONTENT_MAX_W, MAIN_CONTENT_ID, SIDEBAR_GRID_COLUMNS } from '../utils/layout';
import type { ApiGroupDetail, EventWithGroup } from '../types/events';
import { htmlToText } from '../utils/htmlText';
import { CommunityLogo } from '../components/CommunityLogo';
import { GroupReportsPanel } from '../components/GroupReportsPanel';
import { GroupDescriptionExcerpt } from '../components/GroupDescriptionExcerpt';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { FEED_ORIGIN, REGION_NAME, SITE_NAME, SITE_URL } from '../utils/site';
import { buildGroupOgpPath, rankGroupKeywords } from '../utils/groupOgp';

// 過去のイベントは新しい順(order=desc)にこの件数ずつAPIから取得する。
// 未来のイベントは通常この件数を大きく下回るため、1ページ目だけで
// 「今後の開催予定」を取りこぼす心配はない。
// 共有カードの見本の版は1ページ目から求めるので、キーワードを数える件数
// (GROUP_OGP_KEYWORD_SOURCE_COUNT)より少なくしない
const GROUP_EVENTS_PAGE_SIZE = 20;
// 折りたたみ時に見せる説明文の高さ(fontSize sm × lineHeight 1.8 の約5行分)
const BLOG_PARTS_ANCHOR_ID = 'blog-parts';
const BLOG_PARTS_TITLE_ID = 'group-blog-parts-title';
const FEATURED_KEYWORDS_LIMIT = 5;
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

// lg 以上は本文の右の列(side)に「リンク」「開催レポート」「フォロー・共有」をまとめ、トップページと同じく
// スクロールしても上に残す。モバイルはリンクを一覧より前に、フォロー・共有を最後に置く。
// 開催レポートは、モバイルでは過去のイベントのすぐ後(ブログパーツの前)に出すので、本文の中に別に置く。
const GROUP_GRID_AREAS = {
  base: `"about" "main" "tools"`,
  lg: `"main side"`,
};
// 固定したヘッダーの下に右の列を止める位置。トップページの右の列と同じ。
// 列が画面より長いときは、下端が見えるところまで流してから止める(useStickyColumnTop)
const SIDEBAR_STICKY_TOP = '5rem';

// 帯にのせるプロフィールの、読み込み中の形
function GroupHeaderSkeleton() {
  return (
      <Box data-testid={'group-detail-skeleton'}>
        <Stack direction={{base: 'column', lg: 'row'}} spacing={{base: '4', lg: '10'}} align={{base: 'stretch', lg: 'flex-start'}}>
        <Stack direction={'row'} spacing={{base: '4', md: '5'}} align={'flex-start'} flex={'1'} minW={'0'}>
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
        <Stack data-testid={'group-detail-skeleton-about'}
               flex={{lg: '0 0 27.5rem'}}
               spacing={'3'}
               pt={{base: '4', lg: '0'}}
               pl={{lg: '8'}}
               // 線の向きだけを切り替える。'1px solid' のような一括指定は色まで上書きしてしまう
               borderStyle={'solid'}
               borderColor={'border.subtle'}
               borderTopWidth={{base: '1px', lg: '0'}}
               borderLeftWidth={{base: '0', lg: '1px'}}
               borderRightWidth={'0'}
               borderBottomWidth={'0'}
               >
          <Skeleton h={'0.9rem'} w={'40%'} borderRadius={'full'} />
          <Skeleton h={'0.9rem'} w={'96%'} borderRadius={'full'} />
          <Skeleton h={'0.9rem'} w={'88%'} borderRadius={'full'} />
          <Skeleton h={'0.9rem'} w={'64%'} borderRadius={'full'} />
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
      </Box>
  );
}

function GroupProfileSkeleton() {
  return (
      <Grid templateColumns={SIDEBAR_GRID_COLUMNS}
            templateAreas={GROUP_GRID_AREAS}
            columnGap={'7'}
            rowGap={'4'}
            alignItems={'start'}
            mt={{base: '5', md: '2'}}
            >
        <Box gridArea={{base: 'about', lg: 'side'}} px={{base: '4', md: '0'}} pt={{lg: '3'}}>
          <Box bg={'bg.tint'} borderRadius={'xl'} p={{base: '4', md: '5'}} data-testid={'group-detail-skeleton-links'}>
            <Skeleton h={'0.9rem'} w={'30%'} mb={'4'} borderRadius={'full'} />
            <Stack spacing={'2'}>
              <Skeleton h={'2rem'} w={'100%'} borderRadius={'full'} />
              <Skeleton h={'2rem'} w={'100%'} borderRadius={'full'} />
            </Stack>
          </Box>
        </Box>
        <Box gridArea={'main'} minW={0}>
          <Box h={'3.5rem'} />
          <SkeletonEventListView layout={'card'} />
        </Box>
      </Grid>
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
  const { ref: sidebarRef, top: sidebarTop } = useStickyColumnTop<HTMLDivElement>(SIDEBAR_STICKY_TOP);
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
    const feedUrl = group && buildGroupFeedUrl(group.key);
    if (!feedUrl) {
      return;
    }
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.type = 'application/rss+xml';
    link.title = buildGroupFeedTitle(group.title);
    link.href = feedUrl;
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
  const externalLinks = group ? buildGroupExternalLinks(group) : [];
  const reports = group ? getGroupEventReports(group.key) : [];
  const hasDescription = Boolean(group?.description && htmlToText(group.description));
  // 説明文の「続きを読む」の行き先。「イベントに参加する」と同じ主催者のページ
  const descriptionSourceUrl = externalLinks.find((link) => link.id === 'group-url')?.url ?? '';
  // 共有カードの見本。ページの案内(functions/_middleware.ts)と同じく直近のイベントのキーワードから版を決め、
  // 共有先が読みに来る画像と同じ URL にする(Cloudflare の保存を分け合える)
  const ogpPath = group ? buildGroupOgpPath(group, rankGroupKeywords(data.initialEvents)) : null;
  const featuredKeywords = countKeywords(data.initialEvents)
    .slice(0, FEATURED_KEYWORDS_LIMIT)
    .map(([keyword]) => keyword);

  document.title = group
    ? `${group.title} - ${REGION_NAME}のITコミュニティ | ${SITE_NAME}`
    : data.isNotFound
      ? `コミュニティが見つかりません - ${SITE_NAME}`
      : `コミュニティ - ${SITE_NAME}`;

  const structuredData = group
    ? buildGroupPageJsonLd(group, [...upcomingEvents, ...pastEvents])
    : null;


  // 読み込み中とコミュニティがあるときは、プロフィールをページの主役の帯にのせる(見つからない・エラーのときは帯なし)
  const hasBand = data.isLoading || (!data.isNotFound && !data.errorMessage && Boolean(group));
  const breadcrumbEl = (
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
  );
  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <StructuredData id={'structured-data-group'} data={structuredData} />
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      {!hasBand && breadcrumbEl}
      <Box ref={headerBoundaryRef} />
      {hasBand && (
        // プロフィールは押せないのでカードで囲まず、イベントのページと同じく画面の端から端まで白い帯を敷く。
        // 白いヘッダーとのあいだに地の色の細い段が残らないよう、パンくずも帯の中に入れる
        <Box bg={'bg.surface'} borderBottom={'1px solid'} borderColor={'border.default'}>
          {breadcrumbEl}
          <Container as={'header'} maxW={CONTENT_MAX_W} px={'4'} pt={{base: '4', md: '5'}} pb={{base: '5', md: '7'}}>
            {data.isLoading || !group ? <GroupHeaderSkeleton /> : (
            <>
            <Stack direction={{base: 'column', lg: 'row'}} spacing={{base: '4', lg: '10'}} align={{base: 'stretch', lg: 'flex-start'}}>
            <Stack direction={'row'} spacing={{base: '4', md: '5'}} align={'flex-start'} flex={'1'} minW={'0'}>
              <CommunityLogo imageUrl={group.image_url} name={group.title} size={{ base: 64, md: 96 }} alt={group.title} />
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
                             // 押せない札なので、枠線なしの淡い地にする
                             bg={'bg.tint'}
                             boxShadow={'none'}
                             border={'none'}
                             >
                          {keyword}
                        </Tag>
                      </WrapItem>
                    ))}
                  </Wrap>
                )}
              </Box>
            </Stack>
            {hasDescription && (
              // PCでは名前の右の空いている場所に、スマホでは名前の下に、説明の頭だけを置く。
              // 押せないまとまりなので枠は付けず、区切り線で名前と分ける
              <Box as={'section'}
                   aria-labelledby={'group-about-title'}
                   data-testid={'group-about-excerpt'}
                   flex={{lg: '0 0 27.5rem'}}
                   minW={'0'}
                   pt={{base: '4', lg: '0'}}
                   pl={{lg: '8'}}
                   // 線の向きだけを切り替える。'1px solid' のような一括指定は色まで上書きしてしまう
                   borderStyle={'solid'}
                   borderColor={'border.subtle'}
                   borderTopWidth={{base: '1px', lg: '0'}}
                   borderLeftWidth={{base: '0', lg: '1px'}}
                   borderRightWidth={'0'}
                   borderBottomWidth={'0'}
                   >
                <Heading as={'h2'} id={'group-about-title'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'} mb={'2'}>
                  コミュニティについて
                </Heading>
                <GroupDescriptionExcerpt description={group.description ?? ''}
                                         sourceUrl={descriptionSourceUrl}
                                         shownTexts={[group.title, group.sub_title ?? '']}
                                         />
              </Box>
            )}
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
            </>
            )}
          </Container>
        </Box>
      )}
      <Container maxW={CONTENT_MAX_W} w={'100%'} p={{base: '0', md: '4'}} pt={{base: '3', md: '4'}}>
        {data.isLoading ? (
          <GroupProfileSkeleton />
        ) : data.isNotFound ? (
          <EmptyStateBox>
            <Stack alignItems={'center'} py={'4'} spacing={'4'}>
              <Text color={'fg.muted'}>コミュニティが見つかりませんでした</Text>
              <Button as={'a'} href={'/'} size={'sm'} variant={'guide'}>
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
            <Grid templateColumns={SIDEBAR_GRID_COLUMNS}
                  templateAreas={GROUP_GRID_AREAS}
                  columnGap={'7'}
                  rowGap={'4'}
                  alignItems={'start'}
                  mt={{base: '5', md: '2'}}
                  >
              {/* PC では右の列として1つにまとめて上に固定する。モバイルでは箱を消して(contents)、
                  中の2つを一覧の前と後ろの場所にそれぞれ置く */}
              <Box ref={sidebarRef}
                   data-testid={'group-sidebar'}
                   display={{base: 'contents', lg: 'flex'}}
                   flexDirection={'column'}
                   gap={'4'}
                   gridArea={{lg: 'side'}}
                   position={{lg: 'sticky'}}
                   top={{lg: sidebarTop}}
                   pt={{lg: '3'}}
                   >
              {externalLinks.length > 0 && (
                <Box gridArea={{base: 'about', lg: 'auto'}} px={{base: '4', md: '0'}}>
                  {/* 押せない囲みなので、枠線なしの淡い地にする(中のボタンだけが押せる)。
                      説明文はプロフィールの帯に移したので、ここはリンクだけにして位置を動かさない */}
                  <Box as={'section'} bg={'bg.tint'} borderRadius={'xl'} p={{base: '4', md: '5'}}
                               aria-labelledby={'group-links-title'}
                               data-testid={'group-about'}
                               >
                    <Heading as={'h2'} id={'group-links-title'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'} mb={'3'}>
                      リンク
                    </Heading>
                    <Stack spacing={'2'}>
                      {externalLinks.map((link) => (
                        <Button key={link.id}
                                as={'a'}
                                href={link.url}
                                target={'_blank'}
                                rel={'noopener'}
                                size={'sm'}
                                variant={link.variant}
                                fontWeight={link.fontWeight}
                                justifyContent={'space-between'}
                                rightIcon={<ExternalLinkIcon />}
                                >
                          {link.label}
                        </Button>
                      ))}
                    </Stack>
                  </Box>
                </Box>
              )}

              {reports.length > 0 && (
                <Box display={{base: 'none', lg: 'block'}}>
                  <GroupReportsPanel key={group.key} reports={reports} />
                </Box>
              )}

              <Box gridArea={{base: 'tools', lg: 'auto'}} px={{base: '4', md: '0'}}>
                <Box as={'section'} bg={'bg.tint'} borderRadius={'xl'} p={{base: '4', md: '5'}} aria-labelledby={'group-tools-title'}>
                  <Heading as={'h2'} id={'group-tools-title'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'} mb={'3'}>
                    フォロー・共有
                  </Heading>
                  <Wrap spacing={'2'}>
                    {FEED_ORIGIN && (
                      <WrapItem>
                        <Button as={'a'}
                                href={buildGroupFeedUrl(group.key) ?? undefined}
                                target={'_blank'}
                                rel={'noopener'}
                                size={'sm'}
                                variant={'tool'}
                                leftIcon={<FiRss color={'#f26522'} />}
                                >
                          RSS
                        </Button>
                      </WrapItem>
                    )}
                    <WrapItem hideBelow={'md'}>
                      <Button as={'a'}
                              href={`#${BLOG_PARTS_ANCHOR_ID}`}
                              onClick={handleBlogPartsClick}
                              size={'sm'}
                              variant={'tool'}
                              leftIcon={<FiCode />}
                              >
                        ブログパーツ
                      </Button>
                    </WrapItem>
                  </Wrap>
                  <HStack spacing={'2'} mt={'3'}>
                    <Text fontSize={'xs'} color={'fg.muted'}>このページをシェア</Text>
                    <ShareContextIconRow ctx={{
                                           title: `${group.title} - ${REGION_NAME}のITコミュニティ | ${SITE_NAME}`,
                                           url: buildGroupPageUrl(group.key),
                                         }}
                                         nativeShareLabel={'このページを共有'}
                                         />
                  </HStack>
                  {ogpPath && (
                    <ShareCardPreview key={ogpPath} imageUrl={`${SITE_URL}${ogpPath}`} pageUrl={buildGroupPageUrl(group.key)} />
                  )}
                </Box>
              </Box>
              </Box>

              <Box as={'main'} id={MAIN_CONTENT_ID} gridArea={'main'} minW={0}>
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
                              variant={'more'}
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

                {/* PC では右の列に出す */}
                {reports.length > 0 && (
                  <Box display={{base: 'block', lg: 'none'}} mt={'8'} px={{base: '4', md: '0'}} data-testid={'group-reports-mobile'}>
                    <GroupReportsPanel key={group.key} reports={reports} />
                  </Box>
                )}

                {/* 見出しはほかの節(今後の開催予定・過去のイベント)とそろえて外に出し、
                    ウィジェットのカードは外側のカードで包まずに直接並べる。
                    埋め込みの作業は PC でするものなので、スマホでは「フォロー・共有」のボタンごと出さない */}
                <Box id={BLOG_PARTS_ANCHOR_ID}
                     as={'section'}
                     hideBelow={'md'}
                     aria-labelledby={BLOG_PARTS_TITLE_ID}
                     px={{base: '4', md: '0'}}
                     mt={'10'}
                     scrollMarginTop={ANCHOR_SCROLL_MARGIN_TOP}
                     >
                  <SectionHeading id={BLOG_PARTS_TITLE_ID} size={'md'}>
                    ブログパーツ
                  </SectionHeading>
                  <Text fontSize={'sm'} color={'fg.muted'} mt={'1'} mb={'3'}>
                    イベント情報をブログやサイトに埋め込めます。ウィジェットを選ぶと、プレビューと埋め込み用スニペットを確認できます。
                  </Text>
                  <WidgetPartsSection widgets={groupWidgetDefinitions} heading={''} description={''} columns={{base: 1, sm: 2}} />
                </Box>
              </Box>
            </Grid>
          </>
        )}
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default Group;
