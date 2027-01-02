import { useEffect, useState, useSyncExternalStore } from 'react';
import { useParams } from "react-router-dom";
import { SiteHeader, SiteFooter, FooterLastModified } from '../components/Site';
import { useFixedHeaderBoundary, useIsHeadingStuck } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { EventFilterBar } from '../components/EventFilterBar';
import { MarkedFilterToggle } from '../components/MarkedFilterToggle';
import { useMarkedFilterUids } from '../components/useMarkedFilterUids';
import { useFilterSearchParams } from '../components/useFilterSearchParams';
import { EventListView, SkeletonEventListView } from '../components/EventListView';
import { StructuredData } from '../components/StructuredData';
import { ActiveFilterRow, EmptyStateBox, PageIntro, SectionHeading, SectionToolbar } from '../components/PageLayout';
import { MonthIndexButton, MonthIndexPanel } from '../components/MonthIndexPanel';
import { YearArchiveNav, YearStepper } from '../components/YearArchiveNav';
import { YearActivityGrid } from '../components/YearActivityGrid';
import '../style.css';
import {
  Container,
  Box,
  Grid,
  Stack,
  Text,
  Spacer,
  visuallyHiddenStyle,
} from '@chakra-ui/react';
import { sortByStartedAtAsc } from '../utils/eventSort';
import { enrichEventsWithGroups, isVisibleEvent, countGroups, filterEventsByGroup } from '../utils/eventGroups';
import { countKeywords, filterEventsByKeyword } from '../utils/eventKeywords';
import { countAreas, filterEventsByArea, AREA_LABELS, type AreaKey } from '../utils/eventAreas';
import { countMarkedEvents, filterEventsByUids, isMarkedFilterActive, replacePickedFilter, toggleMarkedFilter, withMarkedFilterParam } from '../utils/markedFilter';
import { getMarkedEventsSnapshot, subscribeMarkedEvents } from '../utils/markedEventsStore';
import { jumpToAnchorInPage, settleAfterListRendered } from '../utils/hashScroll';
import { getEventDateAnchorId } from '../utils/eventAnchors';
import { buildDateAnchoredItems } from '../utils/eventListItems';
import { fetchEventsByYear, fetchGroups } from '../utils/api';
import { buildEventListJsonLd } from '../utils/structuredData';
import { PREFECTURE_NAME, SITE_NAME, SITE_URL } from '../utils/site';
import { CONTENT_MAX_W, SIDEBAR_GRID_COLUMNS } from '../utils/layout';
import type { ApiGroup, EventWithGroup } from '../types/events';
import { RecapReturnBar } from '../components/RecapReturnBar';
import { RECAP_RETURN_PARAM, RECAP_RETURN_VALUE, clearRecapReturnYear, getRecapReturnYear, setRecapReturnYear } from '../utils/recapReturn';
import { isRecapYear } from '../utils/recap';
import { sendFilterMetric } from '../utils/metrics';

const YEAR_EVENTS_TITLE_ID = 'year-events-title';

type ListState = {
  isLoading: boolean;
  events: EventWithGroup[];
  groups: ApiGroup[];
  lastModified: string | null;
  errorMessage: string;
};

// サイドバーは lg 以上で追従させる。ただし画面の高さが足りないと下端(年別アーカイブ)が
// 見切れて届かなくなるため、高さに余裕があるときだけにする。
const STICKY_SIDEBAR_SX = {
  '@media screen and (min-width: 62em) and (min-height: 720px)': {
    position: 'sticky',
    top: '5rem',
  },
};

function List({ startYear} : {startYear: number}) {
  const { year: paramYear } = useParams();
  const year = parseInt(paramYear as string);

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
  // 年を切り替えても、選んでいる絞り込み条件はそのまま引き継ぐ
  const yearFilter = { group: selectedGroup, keyword: selectedKeyword, area: selectedArea, marked: isMarkedOnly };
  const [data, setData] = useState<ListState>({
    isLoading: true,
    events: [],
    groups: [],
    lastModified: null,
    errorMessage: ''
  });

  const [recapReturnYear, setRecapReturnYearState] = useState(getRecapReturnYear);
  const isRecapReturnActive = recapReturnYear !== null && recapReturnYear === year && isRecapYear(year);

  useEffect(() => {
    if (searchParams.get(RECAP_RETURN_PARAM) !== RECAP_RETURN_VALUE) {
      return;
    }
    if (isRecapYear(year)) {
      setRecapReturnYear(year);
      setRecapReturnYearState(year);
    }
    const next = new URLSearchParams(searchParams);
    next.delete(RECAP_RETURN_PARAM);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, year]);

  const closeRecapReturn = () => {
    clearRecapReturnYear();
    setRecapReturnYearState(null);
  };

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

  const handleKeywordSelect = (keyword: string | null) => {
    if (keyword) {
      sendFilterMetric('year', 'keyword');
    }
    updateFilterParams((current) => replacePickedFilter(current, keyword ? { keyword } : {}));
  };
  const handleKeywordClick = (keyword: string) => {
    handleKeywordSelect(selectedKeyword === keyword ? null : keyword);
  };

  const handleGroupSelect = (group: string | null) => {
    if (group) {
      sendFilterMetric('year', 'group');
    }
    updateFilterParams((current) => replacePickedFilter(current, group ? { group } : {}));
  };

  const handleAreaSelect = (area: string | null) => {
    if (area) {
      sendFilterMetric('year', 'area');
    }
    updateFilterParams((current) => replacePickedFilter(current, area ? { area } : {}));
  };

  const handleMarkedOnlyToggle = () => {
    if (!isMarkedOnly) {
      sendFilterMetric('year', 'marked');
    }
    updateFilterParams(toggleMarkedFilter);
  };

  // 星の絞り込みと重ねて選ぶので、メニューの件数と項目は星の絞り込みの後のイベントで数える
  const markedEvents = filterEventsByUids(data.events, markedFilterUids);
  const keywordCounts = countKeywords(markedEvents);
  const areaCounts = countAreas(markedEvents);
  const groupCounts = countGroups(markedEvents, data.groups);
  const groupSelectorItems = groupCounts.map((group) => ({ key: group.key, name: group.name, imageUrl: group.imageUrl, events: group.events }));
  const selectedGroupDetail = selectedGroup
    ? data.groups.find((group) => group.key === selectedGroup)
    : null;
  const selectedGroupName = selectedGroup ? (selectedGroupDetail?.title ?? selectedGroup) : null;
  const selectedAreaName = selectedArea ? (AREA_LABELS[selectedArea] ?? selectedArea) : null;
  // 「絞り込み中」の行に出すのはコミュニティ・キーワード・エリアだけ。星はすぐ上のスイッチ自体が状態を示す
  const hasPickedFilter = Boolean(selectedGroup || selectedKeyword || selectedArea);
  const hasActiveFilter = hasPickedFilter || isMarkedOnly;
  const pickedEvents = filterEventsByArea(filterEventsByGroup(filterEventsByKeyword(data.events, selectedKeyword), selectedGroup), selectedArea);
  const events = filterEventsByUids(pickedEvents, markedFilterUids);
  // 星のスイッチは、その年に星付きが1件でもあるときだけ出す(付けている間は出し続ける)
  const isMarkedToggleShown = !data.isLoading && !data.errorMessage
    && (isMarkedOnly || countMarkedEvents(data.events, markedEventsData.records) > 0);
  const markedCount = countMarkedEvents(pickedEvents, markedEventsData.records);

  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();
  const { ref: yearHeadingRef, isStuck: isYearHeadingStuck } = useIsHeadingStuck<HTMLDivElement>();

  document.title = `${year}年 開催イベント - ${SITE_NAME}`;

  useEffect(() => {
    let cancelled = false;

    setData({
      isLoading: true,
      events: [],
      groups: [],
      lastModified: null,
      errorMessage: '',
    });

    const getData = async () => {
      let eventsResponse = null;
      let groups = null;
      try {
        eventsResponse = await fetchEventsByYear(year);
        groups = await fetchGroups();
      }
      catch (err: unknown) {
        if (cancelled) {
          return;
        }

        setData({
          isLoading: false,
          events: [],
          groups: [],
          lastModified: null,
          errorMessage: err instanceof Error ? err.message : String(err),
        });
        return;
      }

      if (cancelled) {
        return;
      }

      const events = enrichEventsWithGroups(
        eventsResponse.events,
        groups,
      );
      setData({
        isLoading: false,
        events: events.filter(isVisibleEvent).sort(sortByStartedAtAsc),
        groups,
        lastModified: eventsResponse.lastModified,
        errorMessage: '',
      });
    };

    getData();

    return () => {
      cancelled = true;
    };
  }, [year]);

  useEffect(() => {
    if (data.isLoading || data.errorMessage) {
      return;
    }

    window.requestAnimationFrame(settleAfterListRendered);
  }, [data.errorMessage, data.isLoading, data.events]);

  const structuredData = !data.isLoading && !data.errorMessage
    ? buildEventListJsonLd(events, `${SITE_URL}/events/${year}`)
    : null;

  const isLoaded = !data.isLoading && !data.errorMessage;
  const listItems = buildDateAnchoredItems(events);
  const jumpToDate = (dateKey: string) => jumpToAnchorInPage(getEventDateAnchorId(dateKey));

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <StructuredData id={'structured-data-events'} data={structuredData} />
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W}
                      items={[
                        { label: 'イベントアーカイブ', href: '/events' },
                        { label: `${year}年`, href: `/events/${year}` },
                      ]}
                      />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        <PageIntro title={`${year}年のイベント`}
                   description={`${PREFECTURE_NAME}内で${year}年に開催されたIT勉強会・コミュニティイベントの一覧です。`}
                   />
        {/* サイドバーのない幅では説明文の下に置く。lg 以上は「月から探す」の囲みの見出しにする。
            押せるのは中の前年・翌年だけなので、サイドバーと同じく枠線のない淡い地で囲む(押せない囲みは淡い地の約束) */}
        <Box display={{ base: 'block', lg: 'none' }} mt={'3'} p={'2'} bg={'bg.tint'} borderRadius={'xl'}>
          <YearStepper startYear={startYear} year={year} yearFilter={yearFilter} />
        </Box>
      </Container>
      <Container maxW={CONTENT_MAX_W} p={{ base: '0', md: '4' }} pt={{ base: '2', md: '2' }}>
        <Grid templateColumns={SIDEBAR_GRID_COLUMNS}
              gap={'7'}
              alignItems={'start'}
              >
          {/* lg 以上の右の列。キーボード操作で一覧より先に届くよう、DOM では main より前に置く */}
          <Stack as={'aside'}
                 aria-label={'年別ナビゲーション'}
                 display={{ base: 'none', lg: 'flex' }}
                 spacing={'4'}
                 pt={'1'} // 左の草のカード(pt=1)と上端をそろえる
                 gridColumn={2}
                 gridRow={1}
                 sx={STICKY_SIDEBAR_SX}
                 >
            <MonthIndexPanel year={year}
                             events={events}
                             isLoading={data.isLoading}
                             onMonthActivate={jumpToDate}
                             header={<YearStepper startYear={startYear} year={year} yearFilter={yearFilter} />}
                             />
            <YearArchiveNav startYear={startYear} selectedYear={year} yearFilter={yearFilter} />
          </Stack>

          <Box as={'main'} minW={0} gridColumn={{ lg: 1 }} gridRow={{ lg: 1 }}>
            {/* sticky 化した見出しバーは座標が動かず境界にできないため、目印として使う */}
            <Box ref={headerBoundaryRef} />
            {!data.errorMessage && (
              <Box px={{ base: '4', md: '0' }} pt={'1'}>
                <YearActivityGrid year={year}
                                  events={events}
                                  allEvents={hasActiveFilter ? data.events : undefined}
                                  isLoading={data.isLoading}
                                  onDayActivate={jumpToDate}
                                  />
              </Box>
            )}
            <Box as={'section'} aria-labelledby={YEAR_EVENTS_TITLE_ID}>
              <SectionToolbar ref={yearHeadingRef}
                              isStuck={isYearHeadingStuck}
                              >
                {/* スクロール中も何年の一覧かが分かるよう、見出しに年を入れる。
                    見出しバーは絞り込みと並んで幅に余裕がないため年だけを
                    見せ、残りは読み上げ用に残す。 */}
                <SectionHeading id={YEAR_EVENTS_TITLE_ID} size={'md'} count={isLoaded ? events.length : null}>
                  {year}年
                  <Text as={'span'} style={visuallyHiddenStyle}>
                    のイベント一覧
                  </Text>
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
                <MonthIndexButton year={year}
                                  events={events}
                                  isLoading={data.isLoading}
                                  onMonthActivate={jumpToDate}
                                  display={{ base: 'inline-flex', lg: 'none' }}
                                  flexShrink={0}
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
              ) : events.length === 0 ? (
                <EmptyStateBox>
                  <Text fontSize={'sm'} color={'fg.muted'}>
                    {isMarkedOnly && !hasPickedFilter
                      ? `${year}年に星を付けたイベントはありません`
                      : hasActiveFilter ? '条件に合うイベントはありません' : `${year}年のイベントはありません`}
                  </Text>
                </EmptyStateBox>
              ) : (
                <EventListView items={listItems}
                               layout={'card'}
                               selectedKeyword={selectedKeyword}
                               onKeywordClick={handleKeywordClick}
                               enableSummarizer
                               summaryDescriptionYear={year}
                               />
              )}
            </Box>
            {data.lastModified && (
              <Box mt={'8'} px={{ base: '4', md: '0' }}>
                <FooterLastModified lastModified={data.lastModified} />
              </Box>
            )}
          </Box>

          {/* lg 未満では右の列がないため、年別アーカイブは見た目どおり一覧の後ろに置く */}
          <Box as={'aside'}
               aria-label={'年別ナビゲーション'}
               display={{ base: 'block', lg: 'none' }}
               px={{ base: '4', md: '0' }}
               >
            <YearArchiveNav startYear={startYear} selectedYear={year} yearFilter={yearFilter} />
          </Box>
        </Grid>
      </Container>
      <SiteFooter bottomSpace={isRecapReturnActive ? '24' : undefined} />
      {isRecapReturnActive && (
        <RecapReturnBar year={year} events={data.events} onClose={closeRecapReturn} />
      )}
    </Box>
  );
}

export default List;
