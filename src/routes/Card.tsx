import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Box,
  Button,
  Flex,
  HStack,
  IconButton,
  Input,
  Skeleton,
  Stack,
  Text,
  VisuallyHidden,
  Wrap,
  WrapItem,
} from '@chakra-ui/react';
import { FiArrowRight, FiPlus, FiX } from 'react-icons/fi';
import { CommunityLogo } from '../components/CommunityLogo';
import { DayOfWeek } from '../components/DayOfWeek';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { IntroCardAvatarPicker } from '../components/IntroCardAvatar';
import { IntroCardEventSheet, IntroCardGroupSheet } from '../components/IntroCardSheets';
import { IntroCardPlacePicker, IntroCardShow } from '../components/IntroCardShare';
import { CardStackIcon, IntroCardStage, PaperCard, PaperSectionLabel, StageAlert, StageHeading } from '../components/IntroCardStage';
import '../style.css';
import {
  INTRO_CARD_MAX_EVENTS,
  INTRO_CARD_MAX_GROUPS,
  applyNewMarkedEvents,
  buildInitialIntroCard,
  formatCardEventDate,
  isValidProfileUrl,
  limitIntroCardNameInput,
  normalizeIntroCardName,
  sortCardEvents,
  toggleLimited,
  type IntroCard,
} from '../utils/introCard';
import { loadIntroCard, saveIntroCard } from '../utils/introCardStore';
import {
  IntroCardIssueError,
  buildIntroCardPayload,
  createIntroCardCode,
  getPlaceCandidates,
  isIntroCardShareAvailable,
  logIntroCardUrlForDev,
  type IntroCardIssueResult,
  type PlaceCandidate,
} from '../utils/introCardShare';
import { fetchEvents } from '../utils/api';
import { RECEIVED_CARDS_PATH, loadReceivedCards } from '../utils/introCardReceived';
import { getPickableEvents } from '../utils/introCardPicker';
import { getMarkedEventsSnapshot, subscribeMarkedEvents } from '../utils/markedEventsStore';
import { loadSearchData, type SearchData } from '../utils/searchData';
import { useNoIndex } from '../utils/useNoIndex';
import { SITE_NAME } from '../utils/site';
import type { ApiEvent, ApiGroup, EventWithGroup } from '../types/events';

type LoadState = { isLoading: boolean; data: SearchData | null; errorMessage: string };
// 作る → (いま参加しているイベントを選ぶ) → 見せる
type Step =
  | { kind: 'edit' }
  | { kind: 'place'; candidates: PlaceCandidate<ApiEvent>[] }
  | { kind: 'show'; place: ApiEvent | null; issued: IntroCardIssueResult };

// 足すボタン。点線のピル型で「ここに入る」と分かるようにする
function AddButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button size={'sm'}
            variant={'outline'}
            borderStyle={'dashed'}
            borderColor={'#c9b8ff'}
            color={'#5b3fd1'}
            bg={'#f6f2ff'}
            _hover={{ bg: '#ede6ff' }}
            _active={{ bg: '#e2d8ff' }}
            borderRadius={'full'}
            leftIcon={<FiPlus aria-hidden />}
            onClick={onClick}
            >
      {children}
    </Button>
  );
}

function Card() {
  useNoIndex();
  document.title = `自己紹介カード - ${SITE_NAME}`;

  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const markedUids = useMemo(() => new Set(Object.keys(markedEventsData.records)), [markedEventsData]);
  const [now] = useState(() => new Date());
  const [load, setLoad] = useState<LoadState>({ isLoading: true, data: null, errorMessage: '' });
  const [card, setCard] = useState<IntroCard | null>(null);
  const [sheet, setSheet] = useState<'events' | 'groups' | null>(null);
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [step, setStep] = useState<Step>({ kind: 'edit' });
  const [receivedCount] = useState(() => loadReceivedCards().length);
  const [isIssuing, setIsIssuing] = useState(false);
  const [issueError, setIssueError] = useState<IntroCardIssueError | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadSearchData()
      .then((data) => {
        if (!cancelled) {
          setLoad({ isLoading: false, data, errorMessage: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoad({ isLoading: false, data: null, errorMessage: err instanceof Error ? err.message : '' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pickableEvents = useMemo(() => (load.data ? getPickableEvents(load.data.events, now) : []), [load.data, now]);

  // 会の一覧が届いてから、前の中身(または★からの初期値)を決める。★の一覧はこの時点のものを使う
  useEffect(() => {
    if (!load.data || card) {
      return;
    }
    const stored = loadIntroCard();
    const marked = new Set(Object.keys(getMarkedEventsSnapshot().records));
    setCard(stored ? applyNewMarkedEvents(stored, marked, load.data.events, now) : buildInitialIntroCard(marked, load.data.events, now));
  }, [load.data, card, now]);

  useEffect(() => {
    if (card) {
      saveIntroCard(card);
    }
  }, [card]);

  const groupsByKey = useMemo(() => new Map((load.data?.groups ?? []).map((group) => [group.key, group])), [load.data]);
  const cardEvents: EventWithGroup[] = useMemo(
    () => (card && load.data ? sortCardEvents(card.events, load.data.events) : []),
    [card, load.data],
  );

  const update = (change: Partial<IntroCard>) => setCard((prev) => (prev ? { ...prev, ...change } : prev));
  const toggleEvent = (uid: string) => setCard((prev) => (prev ? { ...prev, events: toggleLimited(prev.events, uid, INTRO_CARD_MAX_EVENTS) } : prev));
  const toggleGroup = (key: string) => setCard((prev) => (prev ? { ...prev, groups: toggleLimited(prev.groups, key, INTRO_CARD_MAX_GROUPS) } : prev));

  const cardGroups: ApiGroup[] = useMemo(
    () => (card ? card.groups.map((key) => groupsByKey.get(key)).filter((group): group is ApiGroup => group !== undefined) : []),
    [card, groupsByKey],
  );

  const issue = async (place: ApiEvent | null) => {
    if (!card) {
      return;
    }
    setIsIssuing(true);
    setIssueError(null);
    try {
      const issued = await createIntroCardCode(buildIntroCardPayload(card, place?.uid ?? null));
      logIntroCardUrlForDev(issued.code);
      setStep({ kind: 'show', place, issued });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setIssueError(err instanceof IntroCardIssueError ? err : new IntroCardIssueError(false));
    } finally {
      setIsIssuing(false);
    }
  };

  // 「カードを見せる」: その時点の会の一覧から、いま参加しているかもしれない会を探す。
  // 候補が無いとき(取れなかったときも)は、選ぶ画面を出さずに QR を出す
  const startShowing = async () => {
    setIsIssuing(true);
    setIssueError(null);
    let candidates: PlaceCandidate<ApiEvent>[] = [];
    try {
      candidates = getPlaceCandidates((await fetchEvents()).events, new Date());
    } catch {
      candidates = [];
    }
    if (candidates.length > 0) {
      setIsIssuing(false);
      setStep({ kind: 'place', candidates });
      window.scrollTo({ top: 0 });
      return;
    }
    await issue(null);
  };

  const submitPlace = (placeUid: string | null) => {
    if (step.kind !== 'place') {
      return;
    }
    void issue(step.candidates.find(({ event }) => event.uid === placeUid)?.event ?? null);
  };

  const backToEdit = () => {
    setIssueError(null);
    setStep({ kind: 'edit' });
  };

  const issueErrorMessage = issueError && (issueError.isRateLimited
    ? '少し待ってから、もう一度押してください'
    : 'QR を出せませんでした。もう一度押してください');

  const profileUrl = card?.profileUrl ?? '';
  const isUrlInvalid = profileUrl !== '' && !isValidProfileUrl(profileUrl);
  const isEventsFull = (card?.events.length ?? 0) >= INTRO_CARD_MAX_EVENTS;

  return (
    <>
      <IntroCardStage>
        <Box as={'main'}>
          {load.errorMessage ? (
            <PaperCard><Box pt={'4'}><ErrorEventBody message={load.errorMessage} /></Box></PaperCard>
          ) : !card ? (
            <Stack spacing={'6'}>
              <StageHeading>自己紹介カード</StageHeading>
              <Skeleton h={'28rem'} borderRadius={'2xl'} startColor={'whiteAlpha.100'} endColor={'whiteAlpha.300'} />
            </Stack>
          ) : step.kind === 'place' ? (
            <Stack spacing={'3'}>
              <IntroCardPlacePicker candidates={step.candidates} now={new Date()} isIssuing={isIssuing} onSubmit={submitPlace} onBack={backToEdit} />
              {issueErrorMessage && <StageAlert>{issueErrorMessage}</StageAlert>}
            </Stack>
          ) : step.kind === 'show' ? (
            <Stack spacing={'3'}>
              <IntroCardShow name={card.name}
                             avatar={card.avatar || null}
                             groups={cardGroups}
                             place={step.place}
                             code={step.issued.code}
                             expiresAt={step.issued.expiresAt}
                             isIssuing={isIssuing}
                             onReissue={() => void issue(step.place)}
                             onBack={backToEdit}
                             />
              {issueErrorMessage && <StageAlert>{issueErrorMessage}</StageAlert>}
            </Stack>
          ) : (
            <Stack spacing={'7'}>
              <StageHeading>自己紹介カード</StageHeading>
              <PaperCard className={'ic-deal-in'}>
                <Stack spacing={'6'}>
                  <Flex gap={'3'} align={'flex-start'}>
                    <Box mt={'-8'} borderRadius={'full'} border={'4px solid white'} bg={'white'} flexShrink={0}>
                      <IntroCardAvatarPicker name={card.name} imageSrc={card.avatar} onChange={(avatar) => update({ avatar })} />
                    </Box>
                    <Stack spacing={'1.5'} flex={'1'} minW={0} pt={'2'}>
                      <Input value={card.name}
                             onChange={(e) => update({ name: limitIntroCardNameInput(e.target.value) })}
                             onBlur={() => update({ name: normalizeIntroCardName(card.name) })}
                             placeholder={'なまえ'}
                             aria-label={'なまえ'}
                             variant={'flushed'}
                             fontSize={'xl'}
                             fontWeight={'bold'}
                             borderBottomStyle={'dashed'}
                             borderColor={'border.strong'}
                             focusBorderColor={'#9b7bff'}
                             />
                      {isEditingUrl || profileUrl ? (
                        <Input value={profileUrl}
                               onChange={(e) => update({ profileUrl: e.target.value.trim() })}
                               onBlur={() => setIsEditingUrl(false)}
                               autoFocus={isEditingUrl && !profileUrl}
                               type={'url'}
                               inputMode={'url'}
                               placeholder={'https://github.com/…'}
                               aria-label={'プロフィールの URL'}
                               isInvalid={isUrlInvalid}
                               variant={'flushed'}
                               size={'sm'}
                               borderBottomStyle={'dashed'}
                               borderColor={'border.strong'}
                               focusBorderColor={'#9b7bff'}
                               />
                      ) : (
                        <Button variant={'link'} size={'sm'} alignSelf={'flex-start'} color={'#5b3fd1'} textDecoration={'none'} leftIcon={<FiPlus aria-hidden />} onClick={() => setIsEditingUrl(true)}>
                          プロフィールの URL
                        </Button>
                      )}
                    </Stack>
                  </Flex>

                  <Stack spacing={'2.5'}>
                    <PaperSectionLabel count={card.groups.length} max={INTRO_CARD_MAX_GROUPS}>よく行くコミュニティ</PaperSectionLabel>
                    <Wrap spacing={'1.5'}>
                      {card.groups.map((key) => {
                        const group = groupsByKey.get(key);
                        const name = group?.title ?? key;
                        return (
                          <WrapItem key={key} className={'ic-pop'}>
                            <HStack spacing={'1.5'} h={'8'} pl={'1'} pr={'0.5'} borderRadius={'full'} bg={'bg.muted'}>
                              <CommunityLogo imageUrl={group?.image_url} name={name} size={22} />
                              <Text fontSize={'sm'} fontWeight={'bold'} noOfLines={1}>{name}</Text>
                              <IconButton aria-label={`${name} を外す`} icon={<FiX />} size={'xs'} variant={'ghost'} borderRadius={'full'} onClick={() => toggleGroup(key)} />
                            </HStack>
                          </WrapItem>
                        );
                      })}
                      {card.groups.length < INTRO_CARD_MAX_GROUPS && (
                        <WrapItem>
                          <AddButton onClick={() => setSheet('groups')}>コミュニティを選ぶ</AddButton>
                        </WrapItem>
                      )}
                    </Wrap>
                  </Stack>

                  <Stack spacing={'1.5'}>
                    <PaperSectionLabel count={card.events.length} max={INTRO_CARD_MAX_EVENTS}>最近参加したイベント</PaperSectionLabel>
                    <Box as={'ul'} listStyleType={'none'} m={'0'}>
                      {cardEvents.map((event) => {
                        const { date, dayOfWeek } = formatCardEventDate(event.started_at);
                        return (
                          <Flex as={'li'} key={event.uid} className={'ic-pop'} align={'center'} gap={'2'} py={'1.5'} borderBottom={'1px solid'} borderColor={'border.subtle'}>
                            <Text fontSize={'sm'} flexShrink={0} w={'6.5rem'} whiteSpace={'nowrap'}>
                              <Text as={'span'} fontWeight={'bold'}>{date}</Text>(<DayOfWeek dayOfWeek={dayOfWeek} />)
                            </Text>
                            <Text flex={'1'} minW={0} fontSize={'sm'} fontWeight={'bold'} lineHeight={'short'} noOfLines={2}>{event.title}</Text>
                            <IconButton aria-label={`${event.title} を外す`} icon={<FiX />} size={'sm'} variant={'ghost'} borderRadius={'full'} onClick={() => toggleEvent(event.uid)} />
                          </Flex>
                        );
                      })}
                    </Box>
                    <Box pt={'1.5'}>
                      <AddButton onClick={() => setSheet('events')}>{isEventsFull ? '入れ替える' : 'イベントを選ぶ'}</AddButton>
                    </Box>
                  </Stack>
                  <VisuallyHidden aria-live={'polite'}>{`イベント ${card.events.length}件、コミュニティ ${card.groups.length}件`}</VisuallyHidden>
                </Stack>
              </PaperCard>
              {isIntroCardShareAvailable() && (
                <Stack spacing={'2'}>
                  <Button variant={'stage'} size={'lg'} h={'14'} fontSize={'lg'} rightIcon={<FiArrowRight aria-hidden />} isLoading={isIssuing} onClick={() => void startShowing()}>
                    カードを見せる
                  </Button>
                  {issueErrorMessage && <StageAlert>{issueErrorMessage}</StageAlert>}
                </Stack>
              )}
              <Flex justify={'center'}>
                <Button as={'a'} href={RECEIVED_CARDS_PATH} variant={'ghost'} size={'sm'} color={'whiteAlpha.900'} fontWeight={'normal'} borderRadius={'full'} leftIcon={<CardStackIcon />}>
                  もらったカード
                  {receivedCount > 0 && <Text as={'span'} ml={'1.5'} px={'2'} borderRadius={'full'} bg={'whiteAlpha.200'} fontWeight={'bold'} fontSize={'xs'}>{receivedCount}</Text>}
                </Button>
              </Flex>
            </Stack>
          )}
        </Box>
      </IntroCardStage>

      {card && load.data && (
        <>
          <IntroCardEventSheet isOpen={sheet === 'events'}
                               onClose={() => setSheet(null)}
                               events={pickableEvents}
                               groups={load.data.groups}
                               markedUids={markedUids}
                               picked={card.events}
                               cardGroupKeys={card.groups}
                               onToggle={toggleEvent}
                               />
          <IntroCardGroupSheet isOpen={sheet === 'groups'}
                               onClose={() => setSheet(null)}
                               groups={load.data.groups}
                               events={pickableEvents}
                               markedUids={markedUids}
                               picked={card.groups}
                               onToggle={toggleGroup}
                               />
        </>
      )}
    </>
  );
}

export default Card;
