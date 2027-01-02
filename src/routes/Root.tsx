import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { SiteHeader, SiteFooter, FooterLastModified, ICalendarSubscribeOptions } from '../components/Site';
import { useFixedHeaderBoundary, useIsHeadingStuck } from '../utils/headerHooks';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { EventFilterBar } from '../components/EventFilterBar';
import { MarkedFilterToggle } from '../components/MarkedFilterToggle';
import { useMarkedFilterUids } from '../components/useMarkedFilterUids';
import { useFilterSearchParams } from '../components/useFilterSearchParams';
import { ActiveFilterRow, EmptyStateBox, SectionHeading, SectionToolbar } from '../components/PageLayout';
import { GroupMoreEventsLink } from '../components/GroupMoreEventsLink';
import { EventListView, SkeletonEventListView } from '../components/EventListView';
import { EventCalendarPanel } from '../components/EventCalendarPanel';
import { ActiveFilterBadge } from '../components/ActiveFilterBadge';
import { StructuredData } from '../components/StructuredData';
import { LatestReportPanel } from '../components/LatestReportPanel';
import { IntroCardBanner } from '../components/IntroCardBanner';
import { SlidesLinkButton } from '../components/SlidesLinkButton';
import '../style.css';
import {
  Container,
  Box,
  Stack,
  HStack,
  Grid,
  Heading,
  Text,
  Link,
  Button,
  Spacer,
  Wrap,
  WrapItem,
} from '@chakra-ui/react';
import { ExternalLinkIcon } from '@chakra-ui/icons';
import { FaXTwitter } from 'react-icons/fa6';
import { FiArrowRight, FiCalendar } from 'react-icons/fi';
import { useEventsByTiming } from '../utils/eventTiming';
import { enrichEventsWithGroups, countGroups, filterEventsByGroup } from '../utils/eventGroups';
import { countKeywords, filterEventsByKeyword } from '../utils/eventKeywords';
import { countAreas, filterEventsByArea, AREA_LABELS, type AreaKey } from '../utils/eventAreas';
import { countMarkedEvents, filterEventsByUids, isMarkedFilterActive, replacePickedFilter, toggleMarkedFilter, clearMarkedFilter, withMarkedFilterParam } from '../utils/markedFilter';
import { getMarkedEventsSnapshot, subscribeMarkedEvents } from '../utils/markedEventsStore';
import { fetchEvents, fetchGroups } from '../utils/api';
import { useAutoRefresh } from '../utils/autoRefresh';
import { buildDateAnchoredItems } from '../utils/eventListItems';
import { CONTENT_MAX_W, SIDEBAR_GRID_COLUMNS } from '../utils/layout';
import { ANCHOR_NOT_RENDERED_EVENT, jumpToAnchorInPage, settleAfterListRendered } from '../utils/hashScroll';
import { buildEventListJsonLd } from '../utils/structuredData';
import { ICAL_URL, NOTIFY_ORIGIN, PREFECTURE_NAME, REGION_NAME, SITE_NAME, SITE_URL, X_ACCOUNT, X_ACCOUNT_URL } from '../utils/site';
import { buildCurrentYearArchivePath, buildYearArchivePath, getYearBeforeLoadedEvents } from '../utils/yearArchive';
import type { ApiGroup, EventWithGroup } from '../types/events';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { sendFilterMetric } from '../utils/metrics';

const FUTURE_EVENTS_TITLE_ID = 'future-events-title';
const PAST_EVENTS_TITLE_ID = 'past-events-title';
const RECENT_PAST_DAYS = 30;
const RECENT_PAST_MIN_COUNT = 5;

// コミュニティの並び順は、「直近開催イベント」にイベントがあるコミュニティを
// 直近の開催日時が近い順に並べ、続けて「終了したイベント」にしかイベントが
// ないコミュニティを直近の開催日時が新しい順に並べる。
function orderGroupsForRoot(
  futureGroups: ReturnType<typeof countGroups>,
  pastGroups: ReturnType<typeof countGroups>,
) {
  const pastByKey = new Map(pastGroups.map((group) => [group.key, group]));
  const withFuture = futureGroups
    .map((group) => ({
      key: group.key,
      name: group.name,
      imageUrl: group.imageUrl,
      events: [...group.events, ...(pastByKey.get(group.key)?.events ?? [])],
      sortTime: Math.min(...group.events.map((event) => new Date(event.started_at).getTime())),
    }))
    .sort((a, b) => a.sortTime - b.sortTime);

  const futureKeys = new Set(futureGroups.map((group) => group.key));
  const withoutFuture = pastGroups
    .filter((group) => !futureKeys.has(group.key))
    .map((group) => ({
      key: group.key,
      name: group.name,
      imageUrl: group.imageUrl,
      events: group.events,
      sortTime: Math.max(...group.events.map((event) => new Date(event.started_at).getTime())),
    }))
    .sort((a, b) => b.sortTime - a.sortTime);

  return [...withFuture, ...withoutFuture];
}

type RootState = {
  isLoading: boolean;
  events: EventWithGroup[];
  groups: ApiGroup[];
  lastModified: string | null;
  errorMessage: string;
};

function Root() {
  const [searchParams, setSearchParams, updateFilterParams] = useFilterSearchParams();
  const selectedGroup = searchParams.get('group');
  // keyword と group と area は排他。手入力やブックマークなど、複数の
  // クエリが同時に付いた URL が渡された場合は group > keyword > area の
  // 優先順で扱う。
  const selectedKeyword = selectedGroup ? null : searchParams.get('keyword');
  const selectedArea = (selectedGroup || selectedKeyword) ? null : (searchParams.get('area') as AreaKey | null);
  // 星を付けたイベントだけの表示は別枠で、上の 3 つと重ねられる
  const isMarkedOnly = isMarkedFilterActive(searchParams);
  const markedFilterUids = useMarkedFilterUids(isMarkedOnly);
  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const markedUids = useMemo(() => new Set(Object.keys(markedEventsData.records)), [markedEventsData]);
  // 一覧の続きとして年別ページへ案内するときは、選んでいる絞り込み条件を引き継ぐ。
  // ページ上部のナビ(ヘッダーの代わり)からの「アーカイブ」は条件を付けない。
  const yearFilter = { group: selectedGroup, keyword: selectedKeyword, area: selectedArea, marked: isMarkedOnly };
  const [data, setData] = useState<RootState>({
    isLoading: true,
    events: [],
    groups: [],
    lastModified: null,
    errorMessage: ''
  });
  const { futureEvents: allFutureEvents, pastEvents: allPastEvents } = useEventsByTiming(data.events);

  const [isPastExpanded, setIsPastExpanded] = useState(() => window.location.hash.length > 1);
  const [pendingJumpAnchorId, setPendingJumpAnchorId] = useState<string | null>(null);
  const [isIcalExpanded, setIsIcalExpanded] = useState(false);

  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();
  const { ref: futureHeadingRef, isStuck: isFutureHeadingStuck } = useIsHeadingStuck<HTMLDivElement>();
  const { ref: pastHeadingRef, isStuck: isPastHeadingStuck } = useIsHeadingStuck<HTMLDivElement>();

  document.title = `${SITE_NAME} - ${REGION_NAME}のIT勉強会イベント情報ポータルサイト`;

  useEffect(() => {
    const group = searchParams.get('group');
    const keyword = searchParams.get('keyword');
    const area = searchParams.get('area');
    if ([group, keyword, area].filter(Boolean).length > 1) {
      setSearchParams(
        withMarkedFilterParam(group ? { group } : keyword ? { keyword } : { area: area! }, isMarkedFilterActive(searchParams)),
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const isUnmountedRef = useRef(false);
  const loadedGroupsRef = useRef<ApiGroup[] | null>(null);

  const loadData = async () => {
    try {
      const eventsResponse = await fetchEvents();
      // 自動更新でコミュニティだけ取得できなくても、新しいイベントは前回の
      // コミュニティ情報と組み合わせて表示する。
      let groupsError: unknown = null;
      const groups = await fetchGroups().catch((err: unknown) => {
        if (loadedGroupsRef.current) {
          groupsError = err;
          return loadedGroupsRef.current;
        }
        throw err;
      });
      loadedGroupsRef.current = groups;
      if (isUnmountedRef.current) {
        return;
      }
      setData({
        isLoading: false,
        events: enrichEventsWithGroups(eventsResponse.events, groups),
        groups,
        lastModified: eventsResponse.lastModified,
        errorMessage: ''
      });
      // 一覧は更新したうえで失敗として扱い、コミュニティ情報を早めに取り直す。
      if (groupsError) {
        throw groupsError;
      }
    }
    catch (err: unknown) {
      if (isUnmountedRef.current) {
        return;
      }
      const errorMessage = err instanceof Error ? err.message : String(err);
      // 自動更新に失敗しても、表示できている一覧は消さずに残す。
      setData((previous) => (
        previous.isLoading || previous.errorMessage
          ? { isLoading: false, events: [], groups: [], lastModified: null, errorMessage }
          : previous
      ));
      // 自動更新の側で失敗と分かるように伝える。
      throw err;
    }
  };

  useEffect(() => {
    isUnmountedRef.current = false;
    loadData().catch(() => {
      // エラー表示は loadData が済ませている
    });
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  useAutoRefresh(loadData);

  // 自動更新のたびに閲覧位置が動かないよう、data.events の変化ではスクロールしない。
  useEffect(() => {
    if (data.isLoading || data.errorMessage) {
      return;
    }

    window.requestAnimationFrame(settleAfterListRendered);
  }, [data.errorMessage, data.isLoading]);

  // ヘッダーのカレンダーや通知、右カラムのパネルから、まだ描画されていない
  // (畳まれた)日付・イベントへ移動しようとしたら、一覧を開いてから移動する。
  useEffect(() => {
    const handleAnchorNotRendered = (event: Event) => {
      setIsPastExpanded(true);
      setPendingJumpAnchorId((event as CustomEvent<string>).detail);
    };
    window.addEventListener(ANCHOR_NOT_RENDERED_EVENT, handleAnchorNotRendered);
    return () => {
      window.removeEventListener(ANCHOR_NOT_RENDERED_EVENT, handleAnchorNotRendered);
    };
  }, []);

  useEffect(() => {
    if (!pendingJumpAnchorId) {
      return;
    }
    // jumpToAnchor ではなくページ内移動を使う。開いても見つからない(絞り込みで
    // 除外されている等)場合に ANCHOR_NOT_RENDERED_EVENT を投げ直して繰り返さないため。
    jumpToAnchorInPage(pendingJumpAnchorId);
    setPendingJumpAnchorId(null);
  }, [pendingJumpAnchorId, isPastExpanded]);

  const handleKeywordSelect = (keyword: string | null) => {
    if (keyword) {
      sendFilterMetric('top', 'keyword');
    }
    updateFilterParams((current) => replacePickedFilter(current, keyword ? { keyword } : {}));
  };
  const handleKeywordClick = (keyword: string) => {
    handleKeywordSelect(selectedKeyword === keyword ? null : keyword);
  };

  const handleGroupSelect = (group: string | null) => {
    if (group) {
      sendFilterMetric('top', 'group');
    }
    updateFilterParams((current) => replacePickedFilter(current, group ? { group } : {}));
  };

  const handleAreaSelect = (area: string | null) => {
    if (area) {
      sendFilterMetric('top', 'area');
    }
    updateFilterParams((current) => replacePickedFilter(current, area ? { area } : {}));
  };

  const handleMarkedOnlyToggle = () => {
    if (!isMarkedOnly) {
      sendFilterMetric('top', 'marked');
    }
    updateFilterParams(toggleMarkedFilter);
  };

  // 星の絞り込みと重ねて選ぶので、メニューの件数と項目は星の絞り込みの後のイベントで数える
  const markedFutureEvents = filterEventsByUids(allFutureEvents, markedFilterUids);
  const markedPastEvents = filterEventsByUids(allPastEvents, markedFilterUids);
  const keywordCounts = countKeywords([...markedFutureEvents, ...markedPastEvents]);
  const areaCounts = countAreas([...markedFutureEvents, ...markedPastEvents]);
  const groupSelectorItems = orderGroupsForRoot(
    countGroups(markedFutureEvents, data.groups),
    countGroups(markedPastEvents, data.groups),
  );
  const selectedGroupDetail = selectedGroup
    ? data.groups.find((group) => group.key === selectedGroup)
    : null;
  const selectedGroupName = selectedGroup ? (selectedGroupDetail?.title ?? selectedGroup) : null;
  const selectedAreaName = selectedArea ? (AREA_LABELS[selectedArea] ?? selectedArea) : null;
  // 「絞り込み中」の行に出すのはコミュニティ・キーワード・エリアだけ。星はすぐ上のスイッチ自体が状態を示す
  const hasPickedFilter = Boolean(selectedGroup || selectedKeyword || selectedArea);
  const hasActiveFilter = hasPickedFilter || isMarkedOnly;
  const pickedFutureEvents = filterEventsByArea(filterEventsByGroup(filterEventsByKeyword(allFutureEvents, selectedKeyword), selectedGroup), selectedArea);
  const futureEvents = filterEventsByUids(pickedFutureEvents, markedFilterUids);
  // 過去欄の「これより前」は、カレンダーと同じく絞り込みに関係なく、読み込んだ過去のいちばん古い年
  const archiveYearBeforePast = getYearBeforeLoadedEvents(allPastEvents);
  const pickedPastEvents = filterEventsByArea(filterEventsByGroup(filterEventsByKeyword(allPastEvents, selectedKeyword), selectedGroup), selectedArea);
  const pastEvents = filterEventsByUids(pickedPastEvents, markedFilterUids);
  // 星のスイッチは、読み込んだイベントに星付きが1件でもあるときだけ出す(付けている間は出し続ける)
  const isMarkedToggleShown = !data.isLoading && !data.errorMessage
    && (isMarkedOnly || countMarkedEvents([...allFutureEvents, ...allPastEvents], markedEventsData.records) > 0);
  const markedCount = countMarkedEvents([...pickedFutureEvents, ...pickedPastEvents], markedEventsData.records);

  const anchoredDateKeys = new Set<string>();

  const structuredData = !data.isLoading && !data.errorMessage
    ? buildEventListJsonLd([...futureEvents, ...pastEvents], `${SITE_URL}/`)
    : null;

  const upcomingCount = futureEvents.length;
  const recentCutoff = new Date(Date.now() - RECENT_PAST_DAYS * 86400000);
  const recentPastEvents = pastEvents.filter((event, index) => (
    new Date(event.started_at) >= recentCutoff || index < RECENT_PAST_MIN_COUNT
  ));
  const isPastFullyShown = hasActiveFilter || isPastExpanded || recentPastEvents.length >= pastEvents.length;
  const visiblePastEvents = isPastFullyShown ? pastEvents : recentPastEvents;
  const futureListItems = buildDateAnchoredItems(futureEvents, anchoredDateKeys);
  const pastListItems = buildDateAnchoredItems(visiblePastEvents, anchoredDateKeys);

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <StructuredData id={'structured-data-events'} data={structuredData} />
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '4', md: '5' }}>
        <Wrap spacingX={'4'} spacingY={'1'} align={'baseline'}>
          <WrapItem>
            <Text fontSize={'sm'} color={'fg.secondary'}>
              {PREFECTURE_NAME}内で開かれるIT勉強会・コミュニティイベントをまとめています。
            </Text>
          </WrapItem>
          <WrapItem display={{ base: 'none', lg: 'flex' }}>
            <Link href={'/guide'} display={'inline-flex'} alignItems={'center'} gap={'1'} fontSize={'sm'} fontWeight={'bold'} color={'fg.primary'} textDecoration={'none'}>
              はじめての方へ <FiArrowRight aria-hidden />
            </Link>
          </WrapItem>
          <WrapItem display={{ base: 'flex', lg: 'none' }}>
            <HStack spacing={'4'} fontSize={'sm'} fontWeight={'bold'}>
              <Link href={'/guide'} color={'fg.primary'} textDecoration={'none'}>はじめての方へ</Link>
              <Link href={'/groups'} color={'fg.primary'} textDecoration={'none'}>コミュニティ</Link>
              <Link href={buildCurrentYearArchivePath()} color={'fg.primary'} textDecoration={'none'}>アーカイブ</Link>
            </HStack>
          </WrapItem>
        </Wrap>
      </Container>
      <Container maxW={CONTENT_MAX_W} p={{ base: '0', md: '4' }} pt={{ base: '2', md: '2' }}>
        <Grid templateColumns={SIDEBAR_GRID_COLUMNS}
              gap={'7'}
              alignItems={'start'}
              >
          <Box as={'main'} minW={0}>
            {/* イベント名刺の入口。PC では右カラムの開催レポートの下に出す */}
            <Box display={{ base: 'block', lg: 'none' }} pt={'2'} px={{ base: '4', md: '0' }}>
              <IntroCardBanner variant={'strip'} markedUids={markedUids} events={data.events} />
            </Box>
            <Box ref={headerBoundaryRef} />
            <Box as={'section'} aria-labelledby={FUTURE_EVENTS_TITLE_ID}>
              <SectionToolbar ref={futureHeadingRef}
                              isStuck={isFutureHeadingStuck}
                              >
                <SectionHeading id={FUTURE_EVENTS_TITLE_ID}
                                size={'md'}
                                count={!data.isLoading && !data.errorMessage ? upcomingCount : null}
                                >
                  今後の開催予定
                </SectionHeading>
                <Spacer />
                {isMarkedToggleShown && (
                  <MarkedFilterToggle isActive={isMarkedOnly} count={markedCount} onToggle={handleMarkedOnlyToggle} />
                )}
                <EventFilterBar selectedGroup={selectedGroup}
                                selectedGroupName={selectedGroupName}
                                selectedGroupImageUrl={selectedGroupDetail?.image_url}
                                selectedKeyword={selectedKeyword}
                                selectedArea={selectedArea}
                                onGroupSelect={handleGroupSelect}
                                onKeywordSelect={handleKeywordSelect}
                                onAreaSelect={handleAreaSelect}
                                groupSelectorItems={groupSelectorItems}
                                keywordCounts={keywordCounts}
                                areaCounts={areaCounts}
                                isLoading={data.isLoading}
                                errorMessage={data.errorMessage}
                                />
                <SlidesLinkButton selectedGroup={selectedGroup}
                                  selectedKeyword={selectedKeyword}
                                  selectedArea={selectedArea}
                                  />
              </SectionToolbar>
              {hasPickedFilter && (
                <ActiveFilterRow selectedKeyword={selectedKeyword}
                                 selectedGroupName={selectedGroupName}
                                 selectedAreaName={selectedAreaName}
                                 onClearKeyword={() => handleKeywordSelect(null)}
                                 onClearGroup={() => handleGroupSelect(null)}
                                 onClearArea={() => handleAreaSelect(null)}
                                 />
              )}
              {data.isLoading ? (
                <SkeletonEventListView layout={'card'} />
              ) : data.errorMessage ? (
                <EmptyStateBox><ErrorEventBody message={data.errorMessage} /></EmptyStateBox>
              ) : futureEvents.length === 0 ? (
                <EmptyStateBox>
                  <Text fontSize={'sm'} color={'fg.muted'}>
                    {isMarkedOnly && !hasPickedFilter
                      ? '星を付けた開催予定のイベントはありません'
                      : hasActiveFilter ? '条件に合う開催予定のイベントはありません' : '開催予定のイベントはまだありません'}
                  </Text>
                </EmptyStateBox>
              ) : (
                <EventListView items={futureListItems}
                               layout={'card'}
                               selectedKeyword={selectedKeyword}
                               onKeywordClick={handleKeywordClick}
                               enableSummarizer
                               />
              )}
            </Box>

            <Box as={'section'} aria-labelledby={PAST_EVENTS_TITLE_ID} mt={'8'}>
              <SectionToolbar ref={pastHeadingRef} isStuck={isPastHeadingStuck}>
                <SectionHeading id={PAST_EVENTS_TITLE_ID}
                                size={'md'}
                                color={'fg.secondary'}
                                count={hasActiveFilter && !data.isLoading && !data.errorMessage ? pastEvents.length : null}
                                >
                  {hasActiveFilter ? '終了したイベント' : '最近開催されたイベント'}
                </SectionHeading>
              </SectionToolbar>
              {data.isLoading ? (
                <SkeletonEventListView layout={'row'} />
              ) : data.errorMessage ? (
                <EmptyStateBox><ErrorEventBody message={data.errorMessage} /></EmptyStateBox>
              ) : pastEvents.length === 0 ? (
                <EmptyStateBox><Text fontSize={'sm'} color={'fg.muted'}>イベントはありません</Text></EmptyStateBox>
              ) : (
                <EventListView items={pastListItems}
                               layout={'row'}
                               selectedKeyword={selectedKeyword}
                               onKeywordClick={handleKeywordClick}
                               enableSummarizer
                               />
              )}
              {!data.isLoading && !data.errorMessage && (
                <Stack spacing={'4'} mt={'4'} px={{ base: '4', md: '0' }}>
                  {selectedGroup && (
                    <GroupMoreEventsLink groupKey={selectedGroup}
                                         groupName={selectedGroupName ?? selectedGroup}
                                         imageUrl={selectedGroupDetail?.image_url}
                                         />
                  )}
                  <HStack justify={'space-between'} wrap={'wrap'} spacing={'3'}>
                    {!isPastFullyShown ? (
                      <Button size={'sm'}
                              variant={'more'}
                              onClick={() => setIsPastExpanded(true)}
                              >
                        さらに表示
                      </Button>
                    ) : <Box />}
                    <Link href={buildYearArchivePath(archiveYearBeforePast, yearFilter)} display={'inline-flex'} alignItems={'center'} gap={'1'} fontSize={'sm'} fontWeight={'bold'} color={'fg.primary'} textDecoration={'none'}>
                      これより前は {archiveYearBeforePast}年のアーカイブへ <FiArrowRight aria-hidden />
                    </Link>
                  </HStack>
                </Stack>
              )}
            </Box>

            <Stack spacing={'1'} mt={'8'} px={{ base: '4', md: '0' }}>
              {data.lastModified && <FooterLastModified lastModified={data.lastModified} />}
              <Text fontSize={'xs'} color={'fg.muted'}>
                イベント情報は、
                <Link href={'https://connpass.com'} isExternal color={'fg.primary'}>
                  connpass<ExternalLinkIcon mx={'2px'} />
                </Link>
                、コミュニティが提供するイベントカレンダー、過去イベントアーカイブから取得しています。
              </Text>
            </Stack>

            {/* PC では右カラムに出す */}
            <Box display={{ base: 'block', lg: 'none' }} mt={'8'} px={{ base: '4', md: '0' }}>
              <LatestReportPanel layout={'inline'} />
            </Box>
          </Box>

          <Stack as={'aside'}
                 aria-label={'補助情報'}
                 display={{ base: 'none', lg: 'flex' }}
                 position={'sticky'}
                 top={'5rem'}
                 spacing={'4'}
                 pt={'3'}
                 >
            <EventCalendarPanel events={[...futureEvents, ...pastEvents]}
                                rangeEvents={[...allFutureEvents, ...allPastEvents]}
                                notice={hasActiveFilter ? (
                                  <ActiveFilterBadge selectedKeyword={selectedKeyword}
                                                     selectedGroupName={selectedGroupName}
                                                     selectedAreaName={selectedAreaName}
                                                     isMarkedOnly={isMarkedOnly}
                                                     onClearKeyword={() => handleKeywordSelect(null)}
                                                     onClearGroup={() => handleGroupSelect(null)}
                                                     onClearArea={() => handleAreaSelect(null)}
                                                     onClearMarked={() => updateFilterParams(clearMarkedFilter)}
                                                     />
                                ) : null}
                                isLoading={data.isLoading}
                                errorMessage={data.errorMessage}
                                archiveFilter={yearFilter}
                                />
            <LatestReportPanel layout={'stacked'} />
            <IntroCardBanner variant={'panel'} markedUids={markedUids} events={data.events} />
            {(X_ACCOUNT_URL || ICAL_URL || NOTIFY_ORIGIN) && (
              <Stack bg={'bg.tint'} borderRadius={'xl'} p={'4'} spacing={'3'}>
                <Heading as={'h2'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'}>新着イベントを受け取る</Heading>
                {X_ACCOUNT_URL && (
                  <Button as={'a'}
                          href={X_ACCOUNT_URL}
                          target={'_blank'}
                          rel={'noopener'}
                          size={'sm'}
                          variant={'tool'}
                          leftIcon={<FaXTwitter />}
                          justifyContent={'flex-start'}
                          >
                    X で @{X_ACCOUNT} をフォロー
                  </Button>
                )}
                {ICAL_URL && (
                  <Button size={'sm'}
                          variant={'tool'}
                          leftIcon={<FiCalendar />}
                          justifyContent={'flex-start'}
                          aria-expanded={isIcalExpanded}
                          onClick={() => setIsIcalExpanded((current) => !current)}
                          >
                    カレンダーアプリに登録
                  </Button>
                )}
                {isIcalExpanded && <ICalendarSubscribeOptions />}
                {NOTIFY_ORIGIN && (
                  <Text fontSize={'xs'} color={'fg.muted'}>
                    ブラウザへの通知は、画面右上のベルから設定できます。
                  </Text>
                )}
              </Stack>
            )}
          </Stack>
        </Grid>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default Root;
