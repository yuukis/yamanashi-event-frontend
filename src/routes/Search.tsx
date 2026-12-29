import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box,
  Button,
  Container,
  Flex,
  Grid,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  Link,
  LinkBox,
  LinkOverlay,
  SimpleGrid,
  Stack,
  Text,
  useBreakpointValue,
  VisuallyHidden,
  Wrap,
  WrapItem,
} from '@chakra-ui/react';
import { FiArrowRight, FiChevronRight, FiSearch, FiX } from 'react-icons/fi';
import { SiteFooter, SiteHeader } from '../components/Site';
import { CommunityLogo } from '../components/CommunityLogo';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { EventListView, SkeletonEventListView } from '../components/EventListView';
import { HighlightedText } from '../components/HighlightedText';
import { MatchedKeywords } from '../components/MatchedKeywords';
import { EmptyStateBox, PageIntro, SectionHeading } from '../components/PageLayout';
import '../style.css';
import { getEventDescriptionYear } from '../utils/eventDescriptionYear';
import { countKeywords } from '../utils/eventKeywords';
import { useEventsByTiming } from '../utils/eventTiming';
import { buildGroupPagePath } from '../utils/groupPage';
import { settleAfterListRendered } from '../utils/hashScroll';
import { CONTENT_MAX_W, MAIN_CONTENT_ID, SIDEBAR_GRID_COLUMNS } from '../utils/layout';
import { loadSearchData, SEARCH_DATA_MAX_AGE_MS, type SearchData } from '../utils/searchData';
import { dropUnfinishedRomaji, parseSearchQuery, type SearchTerm } from '../utils/searchText';
import { attachGroupDates, getGroupMatchedKeywords, putNameMatchesFirst, SEARCH_INPUT_ID, searchEvents, searchGroups, type GroupWithDates } from '../utils/siteSearch';
import { useNoIndex } from '../utils/useNoIndex';
import type { EventWithGroup } from '../types/events';
import { SITE_NAME } from '../utils/site';

const PAST_PAGE_SIZE = 10;
// 1文字ごとに URL を書き換えると、Safari では短い時間の回数の上限に掛かる
const URL_UPDATE_DELAY_MS = 300;
const EMPTY_DATA: SearchData = { events: [], groups: [], savedAt: 0 };

type LoadState = { isLoading: boolean; data: SearchData; errorMessage: string };

// 入力した言葉。URL の q と合わせ、再読み込みや「戻る」でも同じ結果になるようにする。
function useSearchText() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlText = searchParams.get('q') ?? '';
  const [text, setText] = useState(urlText);
  const [isComposing, setIsComposing] = useState(false);
  // 実際に探す言葉。入力欄に見えている文字とは、変換中だけ違うことがある
  const query = (isComposing ? dropUnfinishedRomaji(text) : text).trim();
  const writtenRef = useRef(urlText);

  // 「戻る」などで URL の側が変わったとき。自分で書いた分では入力欄を書き戻さない
  useEffect(() => {
    if (urlText !== writtenRef.current) {
      writtenRef.current = urlText;
      setText(urlText);
    }
  }, [urlText]);

  useEffect(() => {
    if (query === writtenRef.current.trim()) {
      return;
    }
    const write = () => {
      stop();
      writtenRef.current = query;
      setSearchParams(query ? { q: query } : {}, { replace: true });
    };
    const timer = setTimeout(write, URL_UPDATE_DELAY_MS);
    // 打ってすぐ結果を押したときは、待たずに書く。詳細のシートが積む履歴や、移った先からの
    // 「戻る」が、打つ前の言葉のままにならないようにする。押した先の処理より先に受け取る
    window.addEventListener('click', write, true);
    window.addEventListener('pagehide', write);
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener('click', write, true);
      window.removeEventListener('pagehide', write);
    };
    return stop;
  }, [query, setSearchParams]);

  // 候補を押したときは履歴を積み、「戻る」で候補の並びに戻れるようにする
  const pick = (value: string) => {
    writtenRef.current = value;
    setText(value);
    setSearchParams({ q: value });
    window.scrollTo(0, 0);
  };

  return { text, setText, query, setIsComposing, pick };
}

function toListItems(events: EventWithGroup[]) {
  // 古いイベントは既定の範囲の一覧にないので、説明文を年別の一覧から引く
  return events.map((event) => ({ event, summaryDescriptionYear: getEventDescriptionYear(event) }));
}

function formatGroupDate({ nextEvent, lastEvent }: GroupWithDates): string | null {
  if (nextEvent) {
    const date = new Date(nextEvent.started_at);
    // 開催中のイベントは「次の予定」ではない
    return date.getTime() <= Date.now() ? '開催中' : `次の予定 ${date.getMonth() + 1}/${date.getDate()}`;
  }
  if (lastEvent) {
    const date = new Date(lastEvent.started_at);
    return `直近の開催 ${date.getFullYear()}年${date.getMonth() + 1}月`;
  }
  return null;
}

function CommunityLink({ item, terms }: { item: GroupWithDates; terms?: SearchTerm[] }) {
  const { group } = item;
  const dateText = formatGroupDate(item);
  return (
    <LinkBox as={'li'}
             listStyleType={'none'}
             display={'flex'}
             alignItems={'center'}
             gap={'3'}
             bg={'bg.surface'}
             border={'1px solid'}
             borderColor={'border.default'}
             borderRadius={'xl'}
             px={'3'}
             py={'2.5'}
             transition={'border-color 150ms ease-out'}
             _hover={{ borderColor: 'border.emphasized' }}
             >
      <CommunityLogo imageUrl={group.image_url} name={group.title} size={40} />
      <Box flex={'1'} minW={0}>
        <LinkOverlay href={buildGroupPagePath(group.key)}
                     display={'block'}
                     fontSize={'sm'}
                     fontWeight={'bold'}
                     color={'fg.default'}
                     textDecoration={'none'}
                     _hover={{ textDecoration: 'none' }}
                     >
          <HighlightedText text={group.title} terms={terms} mode={'anywhere'} />
        </LinkOverlay>
        {dateText && <Text fontSize={'xs'} color={'fg.muted'}>{dateText}</Text>}
        {terms && <MatchedKeywords keywords={getGroupMatchedKeywords(group, terms)} terms={terms} mt={'1'} />}
      </Box>
      <Box as={FiChevronRight} flexShrink={0} color={'fg.muted'} aria-hidden />
    </LinkBox>
  );
}

function SearchSection({ id, title, count, children, ...rest }: {
  id: string;
  title: string;
  count?: number;
  children: ReactNode;
  gridArea?: string;
}) {
  return (
    <Stack as={'section'} aria-labelledby={id} spacing={'3'} minW={0} {...rest}>
      <Box px={{ base: '4', md: '0' }}>
        <SectionHeading id={id} size={'md'} count={count}>{title}</SectionHeading>
      </Box>
      {children}
    </Stack>
  );
}

// まだ何も入力していないとき(と、何も見つからなかったとき)に、打たずに選べるようにする。
// 人気順にすると同じコミュニティばかりが目立つので、開催予定があるものだけを並べる。
function SearchSuggestions({ futureEvents, groups, onPick }: {
  futureEvents: EventWithGroup[];
  groups: GroupWithDates[];
  onPick: (keyword: string) => void;
}) {
  const keywords = countKeywords(futureEvents).map(([keyword]) => keyword);
  const upcomingGroups = groups.filter((item) => item.nextEvent);
  return (
    <Stack spacing={'8'}>
      {keywords.length > 0 && (
        <SearchSection id={'search-keywords'} title={'開催予定のあるキーワード'}>
          <Wrap spacing={'2'} px={{ base: '4', md: '0' }}>
            {keywords.map((keyword) => (
              <WrapItem key={keyword}>
                <Button variant={'outline'}
                        h={'2.75rem'}
                        borderRadius={'full'}
                        fontSize={'sm'}
                        fontWeight={'normal'}
                        bg={'bg.surface'}
                        borderColor={'border.strong'}
                        _hover={{ bg: 'bg.surfaceHover' }}
                        _active={{ bg: 'bg.surfaceActive' }}
                        onClick={() => onPick(keyword)}
                        >
                  {keyword}
                </Button>
              </WrapItem>
            ))}
          </Wrap>
        </SearchSection>
      )}
      <SearchSection id={'search-communities'} title={upcomingGroups.length > 0 ? '開催予定のあるコミュニティ' : 'コミュニティから探す'}>
        {upcomingGroups.length > 0 && (
          <SimpleGrid as={'ul'} m={'0'} columns={{ base: 1, md: 2, lg: 3 }} spacing={{ base: '2', md: '3' }} px={{ base: '4', md: '0' }}>
            {upcomingGroups.map((item) => <CommunityLink key={item.group.key} item={item} />)}
          </SimpleGrid>
        )}
        <Box px={{ base: '4', md: '0' }}>
          <Link href={'/groups'} display={'inline-flex'} alignItems={'center'} gap={'1'} fontSize={'sm'} fontWeight={'bold'} color={'fg.primary'} textDecoration={'none'}>
            すべてのコミュニティを見る <FiArrowRight aria-hidden />
          </Link>
        </Box>
      </SearchSection>
    </Stack>
  );
}

function PastResults({ events, terms }: { events: EventWithGroup[]; terms: SearchTerm[] }) {
  const [visibleCount, setVisibleCount] = useState(PAST_PAGE_SIZE);
  // 言葉が変わったら、広げた一覧を最初の件数に戻す。key で作り直すと、開いている詳細パネルまで
  // 開き直されて、入力欄からフォーカスを奪う。
  const [shownTerms, setShownTerms] = useState(terms);
  if (shownTerms !== terms) {
    setShownTerms(terms);
    setVisibleCount(PAST_PAGE_SIZE);
  }
  return (
    <>
      <EventListView items={toListItems(events.slice(0, visibleCount))} layout={'row'} searchTerms={terms} enableSummarizer />
      {visibleCount < events.length && (
        <Box px={{ base: '4', md: '0' }}>
          <Button variant={'more'} size={'sm'} onClick={() => setVisibleCount((count) => count + PAST_PAGE_SIZE * 2)}>
            さらに表示
          </Button>
        </Box>
      )}
    </>
  );
}

function Search() {
  useNoIndex();
  const { text, setText, query, setIsComposing, pick } = useSearchText();
  const [{ isLoading, data, errorMessage }, setState] = useState<LoadState>({ isLoading: true, data: EMPTY_DATA, errorMessage: '' });
  const { futureEvents, pastEvents } = useEventsByTiming(data.events);
  const inputRef = useRef<HTMLInputElement>(null);
  const placeholder = useBreakpointValue(
    { base: '言葉・コミュニティ・場所', md: 'イベント名・コミュニティ・場所などで探す' },
    { ssr: false },
  );

  useEffect(() => {
    document.title = `${query ? `「${query}」の検索結果` : 'イベントを検索'} - ${SITE_NAME}`;
  }, [query]);

  useEffect(() => {
    let isCancelled = false;
    let isRunning = false;
    let savedAt = 0;

    const load = async () => {
      if (isRunning) {
        return;
      }
      isRunning = true;
      try {
        const loaded = await loadSearchData();
        if (isCancelled) {
          return;
        }
        const isFirst = savedAt === 0;
        savedAt = loaded.savedAt;
        setState({ isLoading: false, data: loaded, errorMessage: '' });
        if (isFirst) {
          window.requestAnimationFrame(settleAfterListRendered);
        }
      } catch (err: unknown) {
        // 取り直しに失敗したときは、前のデータのまま使う
        if (!isCancelled && savedAt === 0) {
          setState({ isLoading: false, data: EMPTY_DATA, errorMessage: err instanceof Error ? err.message : String(err) });
        }
      } finally {
        isRunning = false;
      }
    };
    // 全期間の取得は重いので、開いたままでは取り直さない。離れていて戻ってきたときに、
    // 古くなっていれば1回だけ取り直す(載っている予定を「載っていません」と出さないため)。
    const refreshIfOld = () => {
      if (!document.hidden && Date.now() - savedAt >= SEARCH_DATA_MAX_AGE_MS) {
        void load();
      }
    };

    void load();
    document.addEventListener('visibilitychange', refreshIfOld);
    // 「戻る」でページがそのまま復元されたとき
    window.addEventListener('pageshow', refreshIfOld);
    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', refreshIfOld);
      window.removeEventListener('pageshow', refreshIfOld);
    };
  }, []);

  // PC では開いてすぐ打てるようにする。スマホではキーボードが候補を隠すので、押されるまで待つ
  useEffect(() => {
    if (!inputRef.current?.value && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const terms = useMemo(() => parseSearchQuery(query), [query]);
  const foundFuture = useMemo(() => searchEvents(futureEvents, terms), [futureEvents, terms]);
  const foundPast = useMemo(() => searchEvents(pastEvents, terms), [pastEvents, terms]);
  const groups = useMemo(() => attachGroupDates(data.groups, futureEvents, pastEvents), [data.groups, futureEvents, pastEvents]);
  const foundGroups = useMemo(() => {
    const found = new Set(searchGroups(data.groups, terms));
    return putNameMatchesFirst(groups.filter((item) => found.has(item.group)), terms);
  }, [data.groups, groups, terms]);

  const hasQuery = terms.length > 0;
  const hasNoMatch = foundFuture.length + foundPast.length + foundGroups.length === 0;
  const hasGroups = foundGroups.length > 0;
  const isReady = !isLoading && !errorMessage;
  const suggestions = <SearchSuggestions futureEvents={futureEvents} groups={groups} onPick={pick} />;

  // 結果は打つそばから出ているので、確定(Enter)ではキーボードを閉じて結果を見せる
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (query) {
      inputRef.current?.blur();
    }
  };

  let status = '';
  if (isReady && hasQuery) {
    status = hasNoMatch
      ? '見つかりませんでした'
      : `これからのイベント${foundFuture.length}件、コミュニティ${foundGroups.length}件、終了したイベント${foundPast.length}件`;
  }

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <Container as={'main'} id={MAIN_CONTENT_ID} maxW={CONTENT_MAX_W} px={{ base: '0', md: '4' }} pt={{ base: '5', md: '7' }}>
        <Stack spacing={{ base: '3', md: '4' }} maxW={{ lg: 'calc(100% - 20.5rem)' }} px={{ base: '4', md: '0' }}>
          <PageIntro title={'イベントを検索'} />
          <Box as={'form'} role={'search'} onSubmit={handleSubmit}>
            <InputGroup size={'lg'}>
              <InputLeftElement pointerEvents={'none'} color={'fg.primary'} pl={'2'}>
                <FiSearch size={20} aria-hidden />
              </InputLeftElement>
              <Input ref={inputRef}
                     id={SEARCH_INPUT_ID}
                     type={'search'}
                     enterKeyHint={'search'}
                     autoComplete={'off'}
                     aria-label={'検索する言葉'}
                     placeholder={placeholder}
                     value={text}
                     onChange={(event) => setText(event.target.value)}
                     onCompositionStart={() => setIsComposing(true)}
                     onCompositionEnd={() => setIsComposing(false)}
                     pl={'12'}
                     pr={'12'}
                     bg={'bg.surface'}
                     border={'2px solid'}
                     borderColor={'fg.primary'}
                     borderRadius={'full'}
                     fontSize={{ base: 'md', md: 'lg' }}
                     _hover={{ borderColor: 'fg.primary' }}
                     _placeholder={{ color: 'fg.muted' }}
                     // 消すボタンは自前のものを出す
                     sx={{ '&::-webkit-search-cancel-button': { display: 'none' } }}
                     />
              {text && (
                <InputRightElement>
                  <IconButton aria-label={'入力を消す'}
                              icon={<FiX size={18} />}
                              variant={'ghost'}
                              isRound
                              color={'fg.muted'}
                              onClick={() => {
                                setText('');
                                inputRef.current?.focus();
                              }}
                              />
                </InputRightElement>
              )}
            </InputGroup>
          </Box>
          <VisuallyHidden role={'status'}>{status}</VisuallyHidden>
        </Stack>

        <Box mt={{ base: '7', md: '8' }}>
          {isLoading ? (
            <SkeletonEventListView layout={'row'} />
          ) : errorMessage ? (
            <EmptyStateBox><ErrorEventBody message={errorMessage} /></EmptyStateBox>
          ) : !hasQuery ? (
            suggestions
          ) : hasNoMatch ? (
            <Stack spacing={'8'}>
              <EmptyStateBox>
                <Text fontSize={'sm'} color={'fg.muted'} overflowWrap={'anywhere'}>
                  「{query}」に当てはまるイベントやコミュニティは見つかりませんでした。<br />
                  言葉を短くするか、下から選んでみてください。
                </Text>
              </EmptyStateBox>
              {suggestions}
            </Stack>
          ) : (
            <Grid templateColumns={SIDEBAR_GRID_COLUMNS}
                  templateRows={hasGroups ? { lg: 'auto 1fr' } : undefined}
                  templateAreas={{
                    base: hasGroups ? '"future" "groups" "past"' : '"future" "past"',
                    lg: hasGroups ? '"future groups" "past groups"' : '"future ." "past ."',
                  }}
                  columnGap={'7'}
                  rowGap={'8'}
                  alignItems={'start'}
                  >
              <SearchSection id={'search-future'} title={'これからのイベント'} count={foundFuture.length} gridArea={'future'}>
                {foundFuture.length > 0 ? (
                  <EventListView items={toListItems(foundFuture)} layout={'row'} searchTerms={terms} enableSummarizer />
                ) : (
                  <EmptyStateBox>
                    {/* 「ありません」と言い切らない。サイトがまだ知らないだけの予定もある */}
                    <Text fontSize={'sm'} color={'fg.muted'} overflowWrap={'anywhere'}>
                      「{query}」の開催予定は、<Box as={'span'} display={'inline-block'}>いまこのサイトに載っていません</Box>
                    </Text>
                  </EmptyStateBox>
                )}
              </SearchSection>
              {hasGroups && (
                <SearchSection id={'search-groups'} title={'コミュニティ'} count={foundGroups.length} gridArea={'groups'}>
                  <Flex as={'ul'} direction={'column'} gap={'2'} m={'0'} px={{ base: '4', md: '0' }}>
                    {foundGroups.map((item) => <CommunityLink key={item.group.key} item={item} terms={terms} />)}
                  </Flex>
                </SearchSection>
              )}
              {foundPast.length > 0 && (
                <SearchSection id={'search-past'} title={'終了したイベント'} count={foundPast.length} gridArea={'past'}>
                  <PastResults events={foundPast} terms={terms} />
                </SearchSection>
              )}
            </Grid>
          )}
        </Box>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default Search;
