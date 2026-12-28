import icon from "../assets/images/icon.png"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { NotificationButton } from '../components/Notification';
import { FujiBackdrop } from './FujiBackdrop';
import { useSyncCodeFromUrl } from '../utils/sync';
import { MiniEventCalendar } from '../components/MiniEventCalendar';
import { MonthStepButton } from './MonthStepButton';
import {
  Heading,
  Box,
  Grid,
  Center,
  Stack,
  Spacer,
  Link,
  Text,
  Image,
  Button,
  IconButton,
  Input,
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverArrow,
  PopoverHeader,
  PopoverCloseButton,
  PopoverBody,
  HStack,
  Wrap,
  WrapItem,
  useDisclosure,
  useMediaQuery
} from '@chakra-ui/react';
import { RepeatClockIcon } from "@chakra-ui/icons";
import { Github, Calendar3, ChevronRight } from '@chakra-icons/bootstrap';
import { FiCopy, FiCheck, FiCalendar, FiSearch } from 'react-icons/fi';
import { SiGoogle, SiApple } from 'react-icons/si';
import { PiMicrosoftOutlookLogoFill } from 'react-icons/pi';
import { FaXTwitter } from 'react-icons/fa6';
import { formatEventDateKey, getEventAnchorId, getEventDateAnchorId } from '../utils/eventAnchors';
import { sortByStartedAtAsc } from '../utils/eventSort';
import { fetchEvents } from '../utils/api';
import { buildCurrentYearArchivePath } from '../utils/yearArchive';
import { useAutoRefresh } from '../utils/autoRefresh';
import { subscribeNow, getNow } from '../utils/nowTicker';
import { subscribeHeaderVisibility, getHeaderVisible, getNearPageTop, HEADER_HEIGHT } from '../utils/headerVisibility';
import { jumpToAnchor } from '../utils/hashScroll';
import {
  buildCalendarDays,
  buildEventsByDate,
  clampMonthOffset,
  getMonthOffsetRange,
  useTodayDate,
} from '../utils/calendar';
import { SITE_URL, X_ACCOUNT_URL } from '../utils/site';
import { CONTENT_MAX_W } from '../utils/layout';
import { REPORTS_PATH } from '../utils/eventReports';
import { SLIDES_PATH } from '../utils/slides';
import { SEARCH_INPUT_ID, SEARCH_PATH } from '../utils/siteSearch';
import { ongoingDotPulse } from '../utils/animations';
import type { ApiEvent } from '../types/events';
import { formatLastModified } from '../utils/lastModified';

const ICAL_URL = `${SITE_URL}/event.ics`;
const ICAL_CALENDAR_NAME = 'ITイベント - 山梨県';
const ICAL_WEBCAL_URL = ICAL_URL.replace(/^https:\/\//, 'webcal://');
const GOOGLE_CALENDAR_ADD_URL = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(ICAL_WEBCAL_URL)}`;
const OUTLOOK_CALENDAR_ADD_URL = `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(ICAL_URL)}&name=${encodeURIComponent(ICAL_CALENDAR_NAME)}`;
const APPLE_CALENDAR_URL = ICAL_WEBCAL_URL;

export const STICKY_HEADING_TOP = '0';

export const STICKY_HEADING_STUCK_SHADOW = '0 6px 6px -6px rgba(0, 0, 0, 0.2)';

// 「アーカイブ」は今年の年別ページを開く。年ごとのまとめ(/events)へはそこから移れる
function getHeaderNavLinks() {
  return [
    { href: '/groups', label: 'コミュニティ' },
    { href: buildCurrentYearArchivePath(), label: 'アーカイブ' },
    { href: REPORTS_PATH, label: '開催レポート' },
    { href: '/guide', label: 'はじめての方へ' },
  ];
}

function SiteHeaderContent({ maxW }: { maxW: string }) {
  return (
    <>
      <Stack maxW={maxW}
             m={'auto'}
             px={'4'}
             py={{base: '1', md: '3'}}
             direction={'row'}
             spacing={{base: '0', md: '2'}}
             alignItems={'center'}
             bg={'bg.surface'}
             >
        <Link href={'/'} style={{textDecoration: 'none'}} _hover={{opacity: '0.6'}}>
          <Stack direction={'row'} spacing={'3'} alignItems={'center'}>
            <Image src={icon}
                   boxSize={{base: '6', md: '8'}}
                   alt='Yamanashi Developer Hub'
                   />
            <Stack spacing={'0'}>
              <Heading size={{base: 'sm', md: 'md'}}
                       fontWeight={'normal'}
                       lineHeight={'1.2'}
                       noOfLines={1}
                       sx={{'@media screen and (max-width: 374px)': {fontSize: '0.9375rem'}}}
                       >
                <strong>Yamanashi</strong> Developer Hub
              </Heading>
              <Text fontSize={{base: '0.625rem', md: 'xs'}}
                    lineHeight={'1.2'}
                    color={'fg.subtle'}
                    noOfLines={1}
                    >
                山梨のITコミュニティが見つかる
              </Text>
            </Stack>
          </Stack>
        </Link>
        <HStack as={'nav'}
                aria-label={'サイト内'}
                spacing={'5'}
                pl={'6'}
                display={{base: 'none', lg: 'flex'}}
                >
          {getHeaderNavLinks().map((link) => (
            <Link key={link.href}
                  href={link.href}
                  fontSize={'sm'}
                  color={'fg.muted'}
                  textDecoration={'none'}
                  _hover={{color: 'fg.strong', textDecoration: 'none'}}
                  >
              {link.label}
            </Link>
          ))}
        </HStack>
        <Spacer />
        {/* スマホではサイト名が切れないよう、ボタンの間を詰めて右端へ寄せる */}
        <HStack spacing={{base: '0', md: '2'}} mr={{base: '-3', md: '0'}} flexShrink={0}>
          <ICalendarButton />
          <SearchLinkButton />
          <NotificationButton />
        </HStack>
      </Stack>
      <Stack spacing={'2px'}>
        <Box h={'1px'} bg={'impact.500'} />
        <Box h={'1px'} bg={'secondary.500'} />
        <Box h={'1px'} bg={'primary.500'} />
      </Stack>
    </>
  );
}

// ヘッダーは2枚構成。最上部ヘッダーは通常フローでページと一緒にスクロール
// して消え、固定ヘッダーは上スクロール時にスライドインする。ページ上端付近
// では両者の位置ずれが8px未満に収まるため、固定ヘッダーは動かさず・
// アニメーションなしでその場で非表示にして入れ替えを悟らせない。translateY
// で画面外へ逃がすと、ヘッダー内のふきだし(Popover)だけが自身の
// visibility 指定で見え続けたまま一緒にずれてしまう。
export function SiteHeader({ contentMaxW = '980px' }: { contentMaxW?: string } = {}) {
  useSyncCodeFromUrl();
  const isFixedHeaderVisible = useSyncExternalStore(subscribeHeaderVisibility, getHeaderVisible);
  const isNearPageTop = useSyncExternalStore(subscribeHeaderVisibility, getNearPageTop);
  const staticHeaderRef = useRef<HTMLDivElement>(null);

  // 同一内容のヘッダーが2枚あるため、操作可能・支援技術に可視なのは常に
  // 1枚だけにする。固定ヘッダーが非表示の間は visibility: hidden がタブ順と
  // アクセシビリティツリーから除外する。固定ヘッダーの表示中は、その下に
  // 覆われて操作できない最上部ヘッダーを inert にして重複を消す。
  // (inert は React 18 が属性として未対応のため ref で付与する)
  useEffect(() => {
    const staticHeader = staticHeaderRef.current;
    if (!staticHeader) {
      return;
    }
    if (isFixedHeaderVisible) {
      staticHeader.setAttribute('inert', '');
    } else {
      staticHeader.removeAttribute('inert');
    }
  }, [isFixedHeaderVisible]);

  return (
    <>
      {/* 上端付近では最上部ヘッダーを固定ヘッダーより前面にする。慣性
          スクロールの上端到達時、固定ヘッダーの非表示化が処理される前に
          ラバーバンドが始まっても、前面の最上部ヘッダーがページと一緒に
          引っ張られ、背面の固定ヘッダーが上端の隙間を埋める。 */}
      <Box ref={staticHeaderRef}
           w={'100%'}
           bg={'bg.surface'}
           h={HEADER_HEIGHT}
           position={'relative'}
           zIndex={isNearPageTop ? 'banner' : undefined}
           aria-hidden={isFixedHeaderVisible ? true : undefined}
           >
        <SiteHeaderContent maxW={contentMaxW} />
      </Box>
      <Box w={'100%'}
           bg={'bg.surface'}
           position={'fixed'}
           top={'0'}
           left={'0'}
           right={'0'}
           zIndex={'sticky'}
           transform={isFixedHeaderVisible || isNearPageTop ? 'translateY(0)' : 'translateY(-100%)'}
           visibility={isFixedHeaderVisible ? 'visible' : 'hidden'}
           transition={isNearPageTop ? 'none' : 'transform 180ms ease-out, visibility 180ms ease-out'}
           >
        <SiteHeaderContent maxW={contentMaxW} />
      </Box>
    </>
  );
}

// bottomSpace: 画面下に固定したバーがあるページで、フッターの中身が隠れないよう足す余白。
// フッターの外に足すと富士山の下に地が残るので、フッターの中に入れて裾をページの下端まで届かせる。
export function SiteFooter({ bottomSpace }: { bottomSpace?: string } = {}) {
  return (
    // 画面幅いっぱいに置き、富士山を画面の右下の角に裾まで収める。
    // ページ側は縦並びの flex にしてあり、中身が短いページでも mt=auto でページの下端に寄せる。
    // フッターに isolation は付けない。付けると GitHub の吹き出しの重なり順がフッターの中に閉じ込められ、
    // 本文側のアイコンなどが吹き出しの上に出てしまう。山はページ側の isolation の中で文字の奥に入る。
    <Box as={'footer'}
         mt={'auto'}
         pt={'8'}
         position={'relative'}
         >
      {/* はみ出しを隠すのは山だけ。フッター全体で隠すと GitHub ボタンの吹き出しが切れる */}
      <Box position={'absolute'} inset={'0'} overflow={'hidden'} zIndex={-1} pointerEvents={'none'}>
        <FujiBackdrop />
      </Box>
      <Box maxW={CONTENT_MAX_W} mx={'auto'} px={'4'}>
        <Box borderTop={'1px solid'} borderColor={'border.subtle'} />
      </Box>
      <Stack maxW={'980px'} m={'auto'} px={'4'} py={'6'} spacing={'4'} align={'center'}>
        <Wrap justify={'center'} spacing={'4'}>
          <WrapItem>
            <Link href={'/'} fontSize={'sm'} color={'fg.muted'} _hover={{color: 'fg.default'}}>
              トップ
            </Link>
          </WrapItem>
          <WrapItem>
            <Link href={'/guide'} fontSize={'sm'} color={'fg.muted'} _hover={{color: 'fg.default'}}>
              はじめての方へ
            </Link>
          </WrapItem>
          <WrapItem>
            <Link href={'/events'} fontSize={'sm'} color={'fg.muted'} _hover={{color: 'fg.default'}}>
              イベントアーカイブ
            </Link>
          </WrapItem>
          <WrapItem>
            <Link href={REPORTS_PATH} fontSize={'sm'} color={'fg.muted'} _hover={{color: 'fg.default'}}>
              開催レポート
            </Link>
          </WrapItem>
          <WrapItem>
            <Link href={'/groups'} fontSize={'sm'} color={'fg.muted'} _hover={{color: 'fg.default'}}>
              コミュニティ一覧
            </Link>
          </WrapItem>
          <WrapItem>
            <Link href={'/widgets'} fontSize={'sm'} color={'fg.muted'} _hover={{color: 'fg.default'}}>
              ブログパーツ
            </Link>
          </WrapItem>
          <WrapItem>
            <Link href={SLIDES_PATH} fontSize={'sm'} color={'fg.muted'} _hover={{color: 'fg.default'}}>
              スライドモード
            </Link>
          </WrapItem>
        </Wrap>
        <HStack spacing={'3'}>
          <Button as={'a'}
                  href={X_ACCOUNT_URL}
                  target={'_blank'}
                  rel={'noopener'}
                  size={'xs'}
                  variant={'tool'}
                  leftIcon={<FaXTwitter />}
                  >
            Follow
          </Button>
          <GithubButton label={'GitHub'} />
        </HStack>
        <HStack as={'button'}
                type={'button'}
                spacing={'3'}
                cursor={'pointer'}
                bg={'transparent'}
                border={'none'}
                p={'0'}
                pt={'2'}
                aria-label={'ページの先頭へ戻る'}
                onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
                >
          <Image src={icon} boxSize={'6'} alt={'Yamanashi Developer Hub'} />
          <Heading size={'sm'} fontWeight={'normal'} color={'fg.muted'}>
            <strong>Yamanashi</strong> Developer Hub
          </Heading>
        </HStack>
      </Stack>
      {bottomSpace && <Box h={bottomSpace} />}
    </Box>
  );
}

// 検索ページへのリンク。検索ページにいるときは、開き直さずに入力欄へ移る。
function SearchLinkButton() {
  return (
    <IconButton as={'a'}
                href={SEARCH_PATH}
                aria-label={'イベントを検索'}
                title={'イベントを検索'}
                icon={<FiSearch size={18} />}
                variant={'ghost'}
                onClick={(event: MouseEvent<HTMLElement>) => {
                  const input = document.getElementById(SEARCH_INPUT_ID);
                  const opensNewTab = event.metaKey || event.ctrlKey || event.shiftKey;
                  if (input && !opensNewTab) {
                    event.preventDefault();
                    window.scrollTo(0, 0);
                    input.focus({ preventScroll: true });
                  }
                }}
                />
  );
}

export function ICalendarButton() {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [requestedMonthOffset, setRequestedMonthOffset] = useState(0);
  const [isIcalExpanded, setIsIcalExpanded] = useState(false);
  // マウスを乗せられる端末では、日付に乗せると予定がツールチップで出て、押すとすぐ
  // トップの該当日へ移動する。乗せられない端末(スマホなど)では押す前に中身を
  // 確かめる手段がないため、押した日の予定をふきだしの中に出す。
  const [canHover] = useMediaQuery('(hover: hover) and (pointer: fine)');
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const monthLabelRef = useRef<HTMLParagraphElement>(null);
  const today = useTodayDate();
  // 取得したイベントがある月の範囲だけ移動できる(トップのパネル・ウィジェットと同じ)。
  const monthRange = useMemo(() => getMonthOffsetRange(events, today), [events, today]);
  const monthOffset = clampMonthOffset(requestedMonthOffset, monthRange);
  const monthStart = useMemo(
    () => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1),
    [monthOffset, today],
  );
  const monthLabel = monthStart.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: 'long',
  });
  const todayKey = formatEventDateKey(today);
  const calendarDays = useMemo(() => buildCalendarDays(monthStart), [monthStart]);
  const eventsByDate = useMemo(() => buildEventsByDate(events, calendarDays), [calendarDays, events]);

  const isUnmountedRef = useRef(false);

  const loadEvents = () => {
    setIsLoading(true);

    fetchEvents()
      .then((res) => {
        if (!isUnmountedRef.current) {
          setEvents(res.events);
          setErrorMessage('');
        }
      })
      .catch((err) => {
        if (!isUnmountedRef.current) {
          setErrorMessage(err.message);
        }
      })
      .finally(() => {
        if (!isUnmountedRef.current) {
          setIsLoading(false);
        }
      });
  };

  useEffect(() => {
    isUnmountedRef.current = false;
    loadEvents();
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  // 読み込み中の表示に切り替えず、失敗時も表示中の内容を残す。
  useAutoRefresh(async () => {
    const res = await fetchEvents();
    if (!isUnmountedRef.current) {
      setEvents(res.events);
      setErrorMessage('');
    }
  });

  const openCalendar = () => {
    if (errorMessage) {
      loadEvents();
    }

    onOpen();
  };

  const now = useSyncExternalStore(subscribeNow, getNow);

  const hasEventToday = useMemo(
    () => events.some((event) => (
      formatEventDateKey(new Date(event.started_at)) === todayKey
      && now.getTime() <= new Date(event.ended_at).getTime()
    )),
    [events, todayKey, now],
  );

  const hasOngoingEvent = useMemo(
    () => events.some((event) => {
      const nowTime = now.getTime();
      return nowTime >= new Date(event.started_at).getTime() && nowTime <= new Date(event.ended_at).getTime();
    }),
    [events, now],
  );

  const isTodayHighlighted = hasEventToday || hasOngoingEvent;
  const todayLabel = hasOngoingEvent ? '開催中' : '本日開催';

  const closePopover = () => {
    setRequestedMonthOffset(0);
    setSelectedDayKey(null);
    setIsIcalExpanded(false);
    onClose();
  };

  const stepMonth = (offset: number) => {
    setRequestedMonthOffset(clampMonthOffset(offset, monthRange));
    setSelectedDayKey(null);
  };

  const showCurrentMonth = () => {
    // 押したボタンは今月に戻ると消える。フォーカスが body へ外れると
    // ふきだしが closeOnBlur で閉じるため、先に月の見出しへ移しておく。
    monthLabelRef.current?.focus();
    stepMonth(0);
  };

  const selectedDayEvents = selectedDayKey ? (eventsByDate.get(selectedDayKey) ?? []) : [];

  return (
    <Popover isOpen={isOpen} onOpen={openCalendar} onClose={closePopover} placement='bottom-end'>
      <PopoverTrigger>
        <Button variant={'ghost'}
                aria-label={isTodayHighlighted ? `${todayLabel}のイベントがあります` : 'イベントカレンダー'}
                px={{base: '2', md: '4'}}
                minW={{base: '10', md: 'auto'}}
                bg={isTodayHighlighted ? 'bg.impactSubtle' : undefined}
                border={isTodayHighlighted ? '2px solid' : undefined}
                borderColor={isTodayHighlighted ? 'impact.500' : undefined}
                _hover={{bg: isTodayHighlighted ? 'bg.impactSubtleHover' : 'bg.muted'}}
                >
          <Box position={'relative'} display={'inline-flex'}>
            <Calendar3 mr={{base: '0', md: '2'}} color={isTodayHighlighted ? 'fg.impact' : undefined} />
            {hasOngoingEvent && (
              <Box data-testid={'header-ongoing-dot'}
                   position={'absolute'}
                   top={'-1px'}
                   right={{base: '-1px', md: '5px'}}
                   w={'8px'}
                   h={'8px'}
                   borderRadius={'full'}
                   bg={'impact.600'}
                   animation={`${ongoingDotPulse} 1.6s ease-in-out infinite`}
                   sx={{'@media (prefers-reduced-motion: reduce)': {animation: 'none'}}}
                   />
            )}
          </Box>
          <Text display={{base: 'none', md: 'block'}}
                fontWeight={isTodayHighlighted ? 'bold' : 'normal'}
                fontSize={'sm'}
                color={isTodayHighlighted ? 'fg.impact' : undefined}
                >
            {isTodayHighlighted ? todayLabel : 'カレンダー'}
          </Text>
        </Button>
      </PopoverTrigger>
      <PopoverContent w={{base: 'calc(100vw - 24px)', md: '360px'}}>
        <PopoverArrow />
        <PopoverHeader>
          {/* 月の見出しは「今日」ボタンの有無で動かないよう、両脇を同じ幅にして中央に置く。
              右の列は閉じるボタン(絶対配置)の場所。 */}
          <Grid templateColumns={'minmax(0, 1fr) auto minmax(0, 1fr)'} alignItems={'center'} columnGap={'2'}>
            <Box>
              {monthOffset !== 0 && (
                <Button size={'xs'} variant={'tool'} onClick={showCurrentMonth}>
                  今日
                </Button>
              )}
            </Box>
            <HStack spacing={'3'}>
              <MonthStepButton direction={'prev'}
                               isDisabled={monthOffset <= monthRange.min}
                               onStep={() => stepMonth(monthOffset - 1)}
                               />
              <Text ref={monthLabelRef}
                    tabIndex={-1}
                    fontSize={'md'}
                    minW={'6.5rem'}
                    textAlign={'center'}
                    fontWeight={'bold'}
                    _focusVisible={{ outline: 'none' }}
                    >
                {monthLabel}
              </Text>
              <MonthStepButton direction={'next'}
                               isDisabled={monthOffset >= monthRange.max}
                               onStep={() => stepMonth(monthOffset + 1)}
                               />
            </HStack>
            <Box />
          </Grid>
        </PopoverHeader>
        <PopoverCloseButton />
        {/* ふきだしは固定ヘッダーの中にあり、ページをスクロールしても動かない。
            その日の一覧やカレンダー登録を開いて画面より高くなったときに下端へ
            指が届くよう、本文を画面の高さに収めて中でスクロールさせる。
            外枠でスクロールさせると矢印が切れるため本文に付ける。
            4.5rem はふきだしの見出しとヘッダーとの間・画面下の余白の分。 */}
        <PopoverBody maxH={{
                       base: `calc(100dvh - ${HEADER_HEIGHT.base} - 4.5rem)`,
                       md: `calc(100dvh - ${HEADER_HEIGHT.md} - 4.5rem)`,
                     }}
                     overflowY={'auto'}
                     overscrollBehavior={'contain'}
                     >
          <Stack spacing={'4'}>
            <MiniEventCalendar
              calendarDays={calendarDays}
              todayKey={todayKey}
              eventsByDate={eventsByDate}
              isLoading={isLoading}
              errorMessage={errorMessage}
              onDayActivate={(_dayEvents, dayKey) => {
                if (canHover) {
                  jumpToAnchor(getEventDateAnchorId(dayKey));
                  closePopover();
                  return;
                }
                setSelectedDayKey((current) => current === dayKey ? null : dayKey);
              }}
              selectedDayKey={canHover ? undefined : selectedDayKey}
              suppressTooltips={!canHover}
              plainEmptyDays
            />
            {!canHover && selectedDayKey && selectedDayEvents.length > 0 && (
              <CalendarDayEvents dayKey={selectedDayKey}
                                 todayKey={todayKey}
                                 events={selectedDayEvents}
                                 onSelect={(event) => {
                                   jumpToAnchor(getEventAnchorId(event.uid));
                                   closePopover();
                                 }}
                                 />
            )}
            <ICalendarSubscribe isExpanded={isIcalExpanded} onExpand={() => setIsIcalExpanded(true)} />
          </Stack>
        </PopoverBody>
      </PopoverContent>
    </Popover>
  )
}

const DAY_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

// スマホでカレンダーの日付を押したときに出す、その日の予定。行の文字組みは
// 通知ベルの新着の行と揃える。
function CalendarDayEvents({ dayKey, todayKey, events, onSelect }: {
  dayKey: string;
  todayKey: string;
  events: ApiEvent[];
  onSelect: (event: ApiEvent) => void;
}) {
  const [year, month, day] = dayKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  // 日付キーは YYYY-MM-DD なので、文字列の大小がそのまま日付の前後になる。
  const isPast = dayKey < todayKey;
  const sortedEvents = [...events].sort(sortByStartedAtAsc);

  return (
    <Box as={'section'}
         aria-label={`${month}月${day}日のイベント`}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={'md'}
         px={'1'}
         pt={'2'}
         pb={'1'}
         >
      <HStack spacing={'2'} align={'baseline'} px={'2'} pb={'0.5'}>
        <Text fontSize={'sm'} fontWeight={'bold'}>{month}月{day}日({DAY_OF_WEEK[date.getDay()]})</Text>
        <Text fontSize={'xs'} color={'fg.muted'}>{sortedEvents.length}件{isPast && '・開催済み'}</Text>
      </HStack>
      <Stack spacing={'0'}>
        {sortedEvents.map((event) => {
          const startedAt = new Date(event.started_at);
          const time = `${startedAt.getHours()}:${`${startedAt.getMinutes()}`.padStart(2, '0')}〜`;
          const organizer = event.group_name || event.owner_name;

          return (
            <Button key={event.uid}
                    variant={'ghost'}
                    h={'auto'}
                    w={'full'}
                    px={'2'}
                    py={'2'}
                    justifyContent={'flex-start'}
                    fontWeight={'normal'}
                    whiteSpace={'normal'}
                    textAlign={'left'}
                    data-group
                    _hover={{ bg: 'bg.surfaceHover' }}
                    onClick={() => onSelect(event)}
                    >
              <HStack spacing={'3'} align={'center'} w={'full'} minW={0}>
                <Text w={'2.75rem'} flexShrink={0} fontSize={'xs'} color={'fg.muted'} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {time}
                </Text>
                <Box flex={'1'} minW={0}>
                  <Text fontSize={'sm'}
                        fontWeight={'bold'}
                        lineHeight={'short'}
                        color={'fg.default'}
                        noOfLines={2}
                        wordBreak={'break-word'}
                        _groupHover={{ color: 'fg.primary' }}
                        >
                    {event.title}
                  </Text>
                  {organizer && (
                    <Text fontSize={'xs'} color={'fg.subtle'} noOfLines={1} mt={'1'}>{organizer}</Text>
                  )}
                </Box>
                <ChevronRight alignSelf={'center'} flexShrink={0} boxSize={'3'} color={'fg.faint'} aria-hidden />
              </HStack>
            </Button>
          );
        })}
      </Stack>
    </Box>
  );
}

export function ICalendarSubscribe({ isExpanded, onExpand }: { isExpanded: boolean; onExpand: () => void }) {
  if (isExpanded) {
    return (
      <Box borderTop={'1px solid'} borderColor={'border.subtle'} pt={'3'}>
        <ICalendarSubscribeOptions />
      </Box>
    );
  }

  return (
    <Box borderTop={'1px solid'} borderColor={'border.subtle'} pt={'2'}>
      <Button variant={'link'}
              size={'xs'}
              fontWeight={'normal'}
              color={'fg.subtle'}
              leftIcon={<FiCalendar />}
              _hover={{color: 'fg.secondary'}}
              onClick={onExpand}
              >
        お使いのカレンダーアプリでも見られます
      </Button>
    </Box>
  );
}

// 外部カレンダーへの登録リンクとiCalendar URL。表示されたときに
// 最初の登録リンクへフォーカスを移す(展開ボタンを押した直後の想定)。
export function ICalendarSubscribeOptions() {
  const [isUrlCopied, setIsUrlCopied] = useState(false);
  const icalUrlInputRef = useRef<HTMLInputElement>(null);
  const copyFeedbackTimeoutRef = useRef<number | null>(null);
  const firstServiceLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    firstServiceLinkRef.current?.focus();
    return () => {
      if (copyFeedbackTimeoutRef.current !== null) {
        window.clearTimeout(copyFeedbackTimeoutRef.current);
      }
    };
  }, []);

  const handleCopyIcalUrl = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(ICAL_URL)
        .then(() => {
          setIsUrlCopied(true);
          if (copyFeedbackTimeoutRef.current !== null) {
            window.clearTimeout(copyFeedbackTimeoutRef.current);
          }
          copyFeedbackTimeoutRef.current = window.setTimeout(() => {
            setIsUrlCopied(false);
            copyFeedbackTimeoutRef.current = null;
          }, 1500);
        })
        .catch(() => {
          if (copyFeedbackTimeoutRef.current !== null) {
            window.clearTimeout(copyFeedbackTimeoutRef.current);
            copyFeedbackTimeoutRef.current = null;
          }
          setIsUrlCopied(false);
          icalUrlInputRef.current?.select();
        });
    } else {
      setIsUrlCopied(false);
      icalUrlInputRef.current?.select();
    }
  };

  return (
    <Stack spacing={'3'}>
      <Stack spacing={'2'}>
        <Text fontSize={'xs'} fontWeight={'bold'} color={'fg.muted'}>
          外部カレンダーに登録
        </Text>
        <HStack spacing={'2'} align={'stretch'}>
          <Link ref={firstServiceLinkRef}
                href={GOOGLE_CALENDAR_ADD_URL}
                isExternal
                flex={'1'}
                aria-label={'Google カレンダーに登録する'}
                style={{textDecoration: 'none'}}
                >
            <Stack align={'center'}
                   spacing={'1'}
                   border={'1px solid'}
                   borderColor={'border.default'}
                   borderRadius={'md'}
                   py={'2'}
                   _hover={{bg: 'bg.subtle', borderColor: 'border.strong'}}
                   >
              <Center boxSize={'26px'} borderRadius={'md'} bg={'rgba(66,133,244,.12)'}>
                <SiGoogle color={'#4285F4'} size={13} />
              </Center>
              <Text fontSize={'10px'} color={'fg.muted'}>Google</Text>
            </Stack>
          </Link>
          <Link href={OUTLOOK_CALENDAR_ADD_URL}
                isExternal
                flex={'1'}
                aria-label={'Outlook に登録する'}
                style={{textDecoration: 'none'}}
                >
            <Stack align={'center'}
                   spacing={'1'}
                   border={'1px solid'}
                   borderColor={'border.default'}
                   borderRadius={'md'}
                   py={'2'}
                   _hover={{bg: 'bg.subtle', borderColor: 'border.strong'}}
                   >
              <Center boxSize={'26px'} borderRadius={'md'} bg={'rgba(0,120,212,.12)'}>
                <PiMicrosoftOutlookLogoFill color={'#0078D4'} size={15} />
              </Center>
              <Text fontSize={'10px'} color={'fg.muted'}>Outlook</Text>
            </Stack>
          </Link>
          <Link href={APPLE_CALENDAR_URL}
                flex={'1'}
                aria-label={'Apple カレンダーに登録する'}
                style={{textDecoration: 'none'}}
                >
            <Stack align={'center'}
                   spacing={'1'}
                   border={'1px solid'}
                   borderColor={'border.default'}
                   borderRadius={'md'}
                   py={'2'}
                   _hover={{bg: 'bg.subtle', borderColor: 'border.strong'}}
                   >
              <Center boxSize={'26px'} borderRadius={'md'} bg={'gray.800'} _dark={{ bg: 'gray.600' }}>
                <SiApple color={'white'} size={13} />
              </Center>
              <Text fontSize={'10px'} color={'fg.muted'}>Apple</Text>
            </Stack>
          </Link>
        </HStack>
      </Stack>
      <Stack spacing={'2'} borderTop={'1px solid'} borderColor={'border.subtle'} pt={'3'}>
        <Text fontSize={'xs'} fontWeight={'bold'} color={'fg.muted'}>
          iCalendar URL
        </Text>
        <Text fontSize={'xs'} color={'fg.subtle'}>
          URLを直接お使いになりたい方はこちらをご利用ください。
        </Text>
        <HStack spacing={'2'}>
          <Input ref={icalUrlInputRef}
                value={ICAL_URL}
                size={'sm'}
                isReadOnly
                onSelect={(e) => {
                  const inputElement = e.target as HTMLInputElement;
                  inputElement.select();
                }}
                />
          <IconButton aria-label={'iCalendar URLをコピー'}
                      icon={isUrlCopied ? <FiCheck /> : <FiCopy />}
                      size={'sm'}
                      variant={isUrlCopied ? 'solid' : 'outline'}
                      colorScheme={isUrlCopied ? 'green' : undefined}
                      onClick={handleCopyIcalUrl}
                      />
        </HStack>
      </Stack>
    </Stack>
  );
}

export function GithubButton({ label }: { label?: string } = {}) {

  return (
    // isLazy: 閉じているあいだ中身を描かない。描いておくと、見えない吹き出しがページの下にはみ出して空白ができる
    <Popover placement={label ? 'top' : 'bottom-end'} isLazy>
      <PopoverTrigger>
        {label ? (
          <Button size={'xs'} variant={'tool'} leftIcon={<Github />}>
            {label}
          </Button>
        ) : (
          <IconButton aria-label='Git repo' variant={'ghost'} icon={<Github />} />
        )}
      </PopoverTrigger>
      <PopoverContent>
        <PopoverArrow />
        <PopoverHeader>
          <Text fontSize={'sm'}>
            git repo
          </Text>
        </PopoverHeader>
        <PopoverCloseButton />
        <PopoverBody>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-frontend', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-frontend</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-api', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-api</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-icalendar', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-icalendar</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-archive', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-archive</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-notify-backend', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-notify-backend</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-sync-backend', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-sync-backend</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-feed', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-feed</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-stream', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-stream</Text>
            <Spacer />
          </Button>
          <Button w={'100%'} variant={'ghost'} size={'sm'}
                  onClick={() => { window.open('https://github.com/yuukis/yamanashi-event-stream-x', '_blank') }}>
            <Github mr={'2'} />
            <Text fontWeight={'normal'}>yuukis/yamanashi-event-stream-x</Text>
            <Spacer />
          </Button>
        </PopoverBody>
      </PopoverContent>
    </Popover>
  )
}

// イベントが載っているページの下に出す、データの最終更新の日時。
// connpass にあるのにサイトに載っていないとき、見た人が登録時刻と比べて納得できるようにする。
// 出すのはサイトの中でイベントを見て回るページだけ(年のまとめ・スライド・ブログパーツには出さない)。
export function FooterLastModified({ lastModified, now = new Date() }: { lastModified: string; now?: Date }) {
  const lastModifiedString = formatLastModified(lastModified, now);
  if (!lastModifiedString) {
    return null;
  }

  return (
    <Stack direction={'row'}
           alignItems={'center'}
           mb={4}
           spacing={2}
           color={'fg.muted'}
           >
      <RepeatClockIcon w={{base: '3', md: '4'}}
                       h={{base: '3', md: '4'}}
                       aria-hidden
                       />
      <Text fontSize={{base: 'xs', md: 'sm'}}>
        最終更新: { lastModifiedString }
      </Text>
    </Stack>
  );
}
