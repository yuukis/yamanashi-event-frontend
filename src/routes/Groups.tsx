import { useEffect, useMemo, useState } from 'react';
import { SiteHeader, SiteFooter, FooterLastModified } from '../components/Site';
import { useFixedHeaderBoundary, useIsHeadingStuck } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { StructuredData } from '../components/StructuredData';
import { DividedStack, EmptyStateBox, PageIntro, SectionHeading, SectionToolbar } from '../components/PageLayout';
import { CommunityShelf, CommunityShelfSkeleton, OtherCommunityRow } from '../components/CommunityShelf';
import '../style.css';
import {
  Box,
  Button,
  Container,
  HStack,
  Input,
  InputGroup,
  InputLeftElement,
  SimpleGrid,
  Spacer,
  Stack,
  Text,
  Wrap,
  WrapItem,
} from '@chakra-ui/react';
import { SearchIcon } from '@chakra-ui/icons';
import { fetchEventsByYear, fetchGroups, fetchUpcomingEvents, GROUPS_SUMMARY_FIELDS } from '../utils/api';
import {
  buildCommunityShelves,
  buildOtherCommunities,
  buildThemes,
  matchesCommunityQuery,
  mergeEvents,
} from '../utils/communityDirectory';
import { buildGroupsIndexJsonLd } from '../utils/structuredData';
import { CONTENT_MAX_W, MAIN_CONTENT_ID } from '../utils/layout';
import { settleAfterListRendered } from '../utils/hashScroll';
import type { ApiEvent, ApiGroup } from '../types/events';
import { PREFECTURE_NAME, SITE_NAME } from '../utils/site';

const SKELETON_COUNT = 3;
const ACTIVE_SECTION_TITLE_ID = 'active-communities-title';
const OTHER_SECTION_TITLE_ID = 'other-communities-title';

type GroupsState = {
  isLoading: boolean;
  groups: ApiGroup[];
  events: ApiEvent[];
  now: Date;
  lastModified: string | null;
  errorMessage: string;
};

function initialGroupsState(): GroupsState {
  return {
    isLoading: true,
    groups: [],
    events: [],
    now: new Date(),
    lastModified: null,
    errorMessage: '',
  };
}

function Groups() {
  const [data, setData] = useState<GroupsState>(initialGroupsState);
  const [query, setQuery] = useState('');
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);

  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();
  const { ref: toolbarRef, isStuck: isToolbarStuck } = useIsHeadingStuck<HTMLDivElement>();

  document.title = `コミュニティ一覧 - ${SITE_NAME}`;

  useEffect(() => {
    let cancelled = false;
    const now = new Date();
    const thisYear = now.getFullYear();

    Promise.all([
      fetchGroups(GROUPS_SUMMARY_FIELDS),
      // 直近12か月は昨年にまたがるため、昨年と今年の分、それに来年以降の
      // 予定を合わせて取る。
      fetchEventsByYear(thisYear - 1),
      fetchEventsByYear(thisYear),
      fetchUpcomingEvents(),
    ])
      .then(([groups, lastYear, currentYear, upcoming]) => {
        if (cancelled) {
          return;
        }
        setData({
          isLoading: false,
          groups,
          events: mergeEvents(lastYear.events, currentYear.events, upcoming.events),
          now,
          lastModified: upcoming.lastModified ?? currentYear.lastModified,
          errorMessage: '',
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const errorMessage = err instanceof Error ? err.message : String(err);
          setData({ ...initialGroupsState(), isLoading: false, errorMessage });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const shelves = useMemo(
    () => buildCommunityShelves(data.groups, data.events, data.now),
    [data.groups, data.events, data.now],
  );
  const themes = useMemo(() => buildThemes(shelves), [shelves]);
  const otherGroups = useMemo(
    () => buildOtherCommunities(data.groups, new Set(shelves.map((shelf) => shelf.group.key))),
    [data.groups, shelves],
  );

  const visibleShelves = shelves.filter((shelf) => (
    matchesCommunityQuery(shelf.group, query)
    && (!selectedTheme || shelf.keywords.has(selectedTheme))
  ));
  // テーマはイベントのキーワードから作るため、最近のイベントがない
  // コミュニティには当てはめられない。テーマ選択中は「このほか」の一覧を隠す。
  const visibleOtherGroups = selectedTheme ? [] : otherGroups.filter((group) => matchesCommunityQuery(group, query));

  // 構造化データは検索欄やテーマ(一時的なUI状態)に左右されず、ページの
  // 正規のコミュニティ一覧を表す必要があるため、絞り込み前の全件から
  // 表示と同じ順序(活動中→このほか)で組み立てる。
  const structuredData = data.groups.length > 0
    ? buildGroupsIndexJsonLd([...shelves.map((shelf) => shelf.group), ...otherGroups])
    : null;

  const isLoaded = !data.isLoading && !data.errorMessage;
  // 棚のカードも詳細パネルを開くため、ほかの一覧と同じく、描画し終えたら開いていたパネルの後始末をする
  // (戻ってきたときに、もう棚にないイベントを開いたままにしない)。
  useEffect(() => {
    if (isLoaded) {
      window.requestAnimationFrame(settleAfterListRendered);
    }
  }, [isLoaded]);
  const hasNoMatch = isLoaded && visibleShelves.length === 0 && visibleOtherGroups.length === 0;

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <StructuredData id={'structured-data-groups'} data={structuredData} />
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: 'コミュニティ一覧', href: '/groups' }]} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        {/* 活動中・このほかの件数は各セクションの見出しに出すので、ここでは総数を文中に含めるだけにする。 */}
        <PageIntro title={'コミュニティ'}
                   description={`${PREFECTURE_NAME}内で活動する${isLoaded ? `${data.groups.length}の` : ''}ITコミュニティを紹介しています。最近のイベントから、雰囲気の合いそうなコミュニティを見つけてみてください。`}
                   />
      </Container>

      <Container maxW={CONTENT_MAX_W} p={{ base: '0', md: '4' }} pt={{ base: '2', md: '2' }}>
        {/* sticky 化した見出しバーは座標が動かず境界にできないため、目印として使う */}
        <Box ref={headerBoundaryRef} />
        {data.errorMessage ? (
          <Box mx={{ base: '4', md: '0' }}>
            <ErrorEventBody message={data.errorMessage} />
          </Box>
        ) : (
          <Stack as={'main'} id={MAIN_CONTENT_ID} spacing={'8'}>
            <Box as={'section'} aria-labelledby={ACTIVE_SECTION_TITLE_ID}>
              <SectionToolbar ref={toolbarRef} isStuck={isToolbarStuck}>
                <SectionHeading id={ACTIVE_SECTION_TITLE_ID}
                                size={'md'}
                                count={isLoaded ? visibleShelves.length : null}
                                >
                  活動中
                  <Text as={'span'} display={{ base: 'none', sm: 'inline' }}>のコミュニティ</Text>
                </SectionHeading>
                <Spacer />
                <InputGroup size={'sm'} w={{ base: '11rem', md: '16rem' }} flexShrink={1}>
                  <InputLeftElement pointerEvents={'none'}>
                    <SearchIcon color={'fg.subtle'} />
                  </InputLeftElement>
                  <Input bg={'bg.surface'}
                         borderRadius={'full'}
                         placeholder={'名前で検索'}
                         value={query}
                         onChange={(e) => setQuery(e.target.value)}
                         aria-label={'コミュニティ名で検索'}
                         />
                </InputGroup>
              </SectionToolbar>

              {themes.length > 0 && (
                <HStack as={'nav'}
                        aria-label={'テーマで絞り込む'}
                        align={'flex-start'}
                        spacing={'2'}
                        px={{ base: '4', md: '0' }}
                        pb={'3'}
                        >
                  <Text fontSize={'sm'} color={'fg.muted'} flexShrink={0} lineHeight={'2rem'}>テーマ</Text>
                  {/* スマホは1行に並べて横にスクロールさせ、縦に場所を取らないようにする。 */}
                  <Wrap spacing={'1.5'}
                        minW={0}
                        sx={{
                          '& > ul': { flexWrap: { base: 'nowrap', md: 'wrap' } },
                          overflowX: { base: 'auto', md: 'visible' },
                          scrollbarWidth: 'none',
                        }}
                        mr={{ base: '-4', md: '0' }}
                        pr={{ base: '4', md: '0' }}
                        >
                    {[null, ...themes].map((theme) => {
                      const isSelected = selectedTheme === theme;
                      return (
                        <WrapItem key={theme ?? 'all'} flexShrink={0}>
                          <Button size={'sm'}
                                  borderRadius={'full'}
                                  fontWeight={'normal'}
                                  variant={isSelected ? 'solid' : 'outline'}
                                  bg={isSelected ? 'bg.inverted' : 'bg.surface'}
                                  color={isSelected ? 'fg.inverted' : 'fg.secondary'}
                                  borderColor={'border.strong'}
                                  _hover={{ bg: isSelected ? 'bg.invertedHover' : 'bg.subtle' }}
                                  aria-pressed={isSelected}
                                  onClick={() => setSelectedTheme(theme)}
                                  >
                            {theme ?? 'すべて'}
                          </Button>
                        </WrapItem>
                      );
                    })}
                  </Wrap>
                </HStack>
              )}

              <DividedStack mx={{ base: '4', md: '0' }}>
                {data.isLoading && Array.from({ length: SKELETON_COUNT }).map((_, index) => (
                  <CommunityShelfSkeleton key={index} />
                ))}
                {visibleShelves.map((shelf) => (
                  <CommunityShelf key={shelf.group.key} shelf={shelf} now={data.now} />
                ))}
                {hasNoMatch && (
                  <EmptyStateBox mx={'0'}>
                    <Text fontSize={'sm'} color={'fg.muted'}>該当するコミュニティが見つかりませんでした。</Text>
                  </EmptyStateBox>
                )}
              </DividedStack>
            </Box>

            {visibleOtherGroups.length > 0 && (
              <Box as={'section'} aria-labelledby={OTHER_SECTION_TITLE_ID} px={{ base: '4', md: '0' }}>
                <SectionHeading id={OTHER_SECTION_TITLE_ID} size={'md'} count={visibleOtherGroups.length}>
                  このほかのコミュニティ
                </SectionHeading>
                <Text fontSize={'sm'} color={'fg.muted'} mt={'1'} mb={'3'}>
                  各コミュニティのページから、これまでのイベントを見られます。
                </Text>
                <SimpleGrid as={'ul'} columns={{ base: 1, md: 2, lg: 3 }} spacing={'2'}>
                  {visibleOtherGroups.map((group) => (
                    <OtherCommunityRow key={group.key} group={group} />
                  ))}
                </SimpleGrid>
              </Box>
            )}

            {data.lastModified && (
              <Box px={{ base: '4', md: '0' }}>
                <FooterLastModified lastModified={data.lastModified} />
              </Box>
            )}
          </Stack>
        )}
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default Groups;
