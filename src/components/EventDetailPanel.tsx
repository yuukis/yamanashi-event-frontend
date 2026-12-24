import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  Box,
  Button,
  Drawer,
  DrawerContent,
  DrawerOverlay,
  Flex,
  HStack,
  Heading,
  IconButton,
  Image,
  Link,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  Stack,
  Text,
  useToast,
} from '@chakra-ui/react';
import type { IconType } from 'react-icons';
import { FaXTwitter } from 'react-icons/fa6';
import { FiArchive, FiCalendar, FiExternalLink, FiGlobe, FiLink, FiMapPin, FiShare2, FiUser, FiUsers, FiX } from 'react-icons/fi';
import { PRESS_TRANSITION, REDUCED_MOTION, panelSlideIn, panelSwitch } from '../utils/animations';
import { isEventDetailSwitched } from '../utils/eventDetailStore';
import { getEventSummary, subscribeEventSummaries, updateEventSummary } from '../utils/eventSummaryStore';
import { copyEventLink } from '../utils/copyEventLink';
import { formatEventPeriod, formatEventSeats, getEventCtaLabel } from '../utils/eventDetail';
import { buildGroupPagePath } from '../utils/groupPage';
import { useLogoBackground } from '../utils/logoBackground';
import { buildEventShareUrl, buildXShareUrl, isNativeShareSupported, shareEventViaNativeShare, toEventShareContext } from '../utils/share';
import { MarkButton } from './MarkButton';
import { EventImage } from './EventImage';
import { EventDescriptionExcerpt } from './EventDescriptionExcerpt';
import { EventDescriptionSummary, SummaryIcon } from './EventDescriptionSummary';
import { useEventSummarizerSupport } from './useEventSummarizerSupport';
import type { EventCardData } from './useEventBodyData';

const PANEL_LABEL = 'イベントの詳細';
const PANEL_WIDTH = '440px';
// 上の部分をこれだけ下へなぞったら閉じる
const SWIPE_CLOSE_DISTANCE = 60;

// 押すとそれぞれの動きをするもの。ここを押したときはパネルを閉じない。
// カードは、押すとパネルの中身を切り替える。portal は吹き出しやメニューなど。
const NOT_BLANK_SELECTOR = 'a, button, input, select, textarea, label, summary, [role="button"], [role="dialog"], [data-event-card], .chakra-portal';

function isBlankArea(target: EventTarget | null): boolean {
  return target instanceof Element && !target.closest(NOT_BLANK_SELECTOR);
}

function getStatusText(d: EventCardData): string {
  if (d.has_ended) {
    return '終了したイベント';
  }
  if (d.is_ongoing) {
    return '開催中';
  }
  if (d.is_today) {
    return '本日開催';
  }
  if (d.days_until === 1) {
    return '明日開催';
  }
  return `開催まであと${d.days_until}日`;
}

function InfoRow({ icon, children, action }: { icon: IconType; children: ReactNode; action?: ReactNode }) {
  return (
    <HStack align={'flex-start'} spacing={'3'}>
      <Box as={icon} boxSize={'4'} mt={'1'} flexShrink={0} color={'fg.muted'} aria-hidden />
      <Box flex={'1'} minW={0} overflowWrap={'anywhere'}>{children}</Box>
      {action}
    </HStack>
  );
}

function ActionLink({ href, isExternal = false, children }: { href: string; isExternal?: boolean; children: ReactNode }) {
  return (
    <Link href={href}
          isExternal={isExternal}
          flexShrink={0}
          fontSize={'sm'}
          lineHeight={'6'}
          fontWeight={'medium'}
          color={'fg.primary'}
          textDecoration={'none'}
          _hover={{ textDecoration: 'underline' }}
          // 見た目の行の高さは変えずに、指で押せる範囲だけを 44px に広げる
          position={'relative'}
          _before={{ content: '""', position: 'absolute', insetY: '-10px', insetX: '-8px' }}
          >
      {children}
    </Link>
  );
}

function SubLink({ href, icon, children }: { href: string; icon: IconType; children: ReactNode }) {
  return (
    <Link href={href}
          isExternal
          display={'flex'}
          alignItems={'center'}
          gap={'3'}
          minH={'2.75rem'}
          fontSize={'sm'}
          color={'fg.secondary'}
          textDecoration={'none'}
          _hover={{ textDecoration: 'underline' }}
          >
      <Box as={icon} boxSize={'4'} color={'fg.muted'} aria-hidden />
      <Box as={'span'} flex={'1'}>{children}</Box>
      <Box as={FiExternalLink} color={'fg.muted'} aria-hidden />
    </Link>
  );
}

function ShareAction({ d }: { d: EventCardData }) {
  const toast = useToast();
  const buttonProps = { 'aria-label': 'シェア', icon: <FiShare2 />, variant: 'ghost', color: 'fg.muted', fontSize: 'lg' };

  // スマホでは端末の共有画面を直接出す。そこから X もリンクのコピーも選べる。
  if (!d.isDesktopScreenSize && isNativeShareSupported()) {
    return <IconButton {...buttonProps} onClick={() => shareEventViaNativeShare(d.event, toast)} />;
  }
  return (
    <Menu placement={'bottom-end'} isLazy>
      <MenuButton as={IconButton} {...buttonProps} />
      <MenuList fontSize={'sm'} zIndex={'popover'}>
        <MenuItem icon={<FaXTwitter />} onClick={() => window.open(buildXShareUrl(toEventShareContext(d.event)))}>
          X(Twitter)でシェア
        </MenuItem>
        <MenuItem icon={<FiLink />} onClick={() => copyEventLink(buildEventShareUrl(d.event.uid), toast)}>
          リンクをコピー
        </MenuItem>
      </MenuList>
    </Menu>
  );
}

function CommunityRow({ d }: { d: EventCardData }) {
  const logoBackground = useLogoBackground(d.group_image_url);
  const action = d.has_group_page
    ? <ActionLink href={buildGroupPagePath(d.group_key!)}>コミュニティを見る</ActionLink>
    : undefined;

  if (!d.group_image_url) {
    return <InfoRow icon={FiUsers} action={action}>{d.group_name}</InfoRow>;
  }
  return (
    // ロゴはアイコンより大きいぶん左右にはみ出させ、文字の左端をほかの行とそろえる
    <HStack spacing={'2'}>
      <Box boxSize={'6'}
           ml={'-1'}
           flexShrink={0}
           p={'0.5'}
           bg={logoBackground}
           border={'1px solid'}
           borderColor={'border.default'}
           borderRadius={'md'}
           overflow={'hidden'}
           >
        <Image src={d.group_image_url} alt={''} w={'100%'} h={'100%'} fit={'contain'} />
      </Box>
      <Box flex={'1'} minW={0}>{d.group_name}</Box>
      {action}
    </HStack>
  );
}

function PanelContent({ d, onClose }: { d: EventCardData; onClose: () => void }) {
  const canSummarize = useEventSummarizerSupport(d.enableSummarizer);
  const [isImageFailed, setIsImageFailed] = useState(false);
  const swipeStartYRef = useRef<number | null>(null);
  const { event } = d;
  const isSummaryOpen = useSyncExternalStore(subscribeEventSummaries, () => getEventSummary(event.uid).isOpen);
  const setIsSummaryOpen = (isOpen: boolean) => updateEventSummary(event.uid, { isOpen });
  const ctaLabel = d.event_url ? getEventCtaLabel(d.event_url, d.has_ended) : null;
  const seats = formatEventSeats(event, d.has_ended);

  return (
    <>
      <Box flexShrink={0}
           onTouchStart={(e) => { swipeStartYRef.current = e.touches[0].clientY; }}
           onTouchEnd={(e) => {
             const startY = swipeStartYRef.current;
             swipeStartYRef.current = null;
             if (!d.isSidePanel && startY !== null && e.changedTouches[0].clientY - startY > SWIPE_CLOSE_DISTANCE) {
               onClose();
             }
           }}
           >
        {!d.isSidePanel && <Box w={'10'} h={'1'} mt={'2'} mx={'auto'} borderRadius={'full'} bg={'bg.strong'} aria-hidden />}
        <Flex align={'center'}
              justify={'space-between'}
              pl={{ base: '5', md: '7' }}
              pr={{ base: '2', md: '4' }}
              py={{ base: '0', md: '2' }}
              borderBottom={{ md: '1px solid' }}
              borderColor={{ md: 'border.subtle' }}
              >
          <Text fontSize={'sm'} color={'fg.muted'}>{getStatusText(d)}</Text>
          <HStack spacing={'0'}>
            <ShareAction d={d} />
            <IconButton aria-label={'詳細を閉じる'} icon={<FiX />} variant={'ghost'} color={'fg.muted'} fontSize={'xl'} onClick={onClose} />
          </HStack>
        </Flex>
      </Box>

      <Box flex={'1'} minH={0} overflowY={'auto'} overscrollBehavior={'contain'} px={{ base: '5', md: '7' }} pt={{ base: '1', md: '5' }} pb={'4'}>
        {event.image_url && !isImageFailed && (
          // 説明文が最初の画面に入るよう、画像は低めにおさえる
          <Box position={'relative'} h={{ base: '7.5rem', md: '10rem' }} mb={'4'} borderRadius={'lg'} overflow={'hidden'} bg={'bg.muted'}>
            <EventImage src={event.image_url} onError={() => setIsImageFailed(true)} />
          </Box>
        )}
        <Heading as={'h2'} fontSize={'xl'} lineHeight={'1.4'} color={'fg.default'} overflowWrap={'anywhere'}>
          {d.title}
        </Heading>
        {d.sub_title && <Text mt={'1'} fontSize={'15px'} color={'fg.muted'}>{d.sub_title}</Text>}

        <Stack spacing={'3'} mt={'4'} fontSize={'15px'} color={'fg.default'}>
          <InfoRow icon={FiCalendar}>{formatEventPeriod(d.start_date, d.end_date)}</InfoRow>
          {d.venueText && (
            <InfoRow icon={d.isOnline ? FiGlobe : FiMapPin}
                     action={!d.isOnline && <ActionLink href={d.event_map_url} isExternal>地図で見る</ActionLink>}
                     >
              {d.venueText}
              {d.venueAddress && <Text fontSize={'sm'} color={'fg.muted'}>{d.venueAddress}</Text>}
            </InfoRow>
          )}
          {d.group_name && <CommunityRow d={d} />}
          {seats && <InfoRow icon={FiUser}>{seats}</InfoRow>}
        </Stack>

        <Flex align={'center'} justify={'space-between'} mt={'5'} pt={'4'} mb={'2'} minH={'8'} borderTop={'1px solid'} borderColor={'border.default'}>
          <Heading as={'h3'} fontSize={'md'} color={'fg.default'}>イベントについて</Heading>
          {canSummarize && !isSummaryOpen && (
            <Button size={'sm'} variant={'outline'} fontWeight={'normal'} leftIcon={<SummaryIcon />} onClick={() => setIsSummaryOpen(true)}>
              AIで要約
            </Button>
          )}
        </Flex>
        {canSummarize && (
          <Box mb={isSummaryOpen ? '4' : '0'}>
            <EventDescriptionSummary eventUid={event.uid}
                                     eventTitle={d.title}
                                     eventUrl={d.event_url}
                                     descriptionYear={d.summaryDescriptionYear}
                                     isOpen={isSummaryOpen}
                                     onClose={() => setIsSummaryOpen(false)}
                                     />
          </Box>
        )}
        <EventDescriptionExcerpt eventUid={event.uid}
                                 eventUrl={d.event_url}
                                 descriptionYear={d.summaryDescriptionYear}
                                 shownTexts={[d.title, d.sub_title ?? '']}
                                 />

        <Box mt={'3'} pt={'1'} borderTop={'1px solid'} borderColor={'border.default'}>
          <SubLink href={d.event_x_search_url} icon={FaXTwitter}>{d.x_search_label}</SubLink>
          {d.is_archive_event && d.archive_url && <SubLink href={d.archive_url} icon={FiArchive}>アーカイブ元を開く</SubLink>}
        </Box>
      </Box>

      <Box flexShrink={0}
           px={{ base: '5', md: '7' }}
           pt={'3'}
           pb={'calc(1rem + env(safe-area-inset-bottom))'}
           borderTop={'1px solid'}
           borderColor={'border.default'}
           >
        <HStack spacing={'2.5'} justify={'flex-end'}>
          {ctaLabel && (
            <Button as={'a'}
                    href={d.event_url}
                    target={'_blank'}
                    rel={'noopener'}
                    flex={'1'}
                    h={'12'}
                    bg={'primary.900'}
                    color={'white'}
                    textDecoration={'none'}
                    _hover={{ bg: 'primary.800' }}
                    _active={{ bg: 'primary.900', transform: 'scale(0.97)' }}
                    transition={`${PRESS_TRANSITION}, background-color 150ms ease-out`}
                    sx={{ [REDUCED_MOTION]: { '&:active': { transform: 'none' } } }}
                    rightIcon={<FiExternalLink />}
                    >
              {ctaLabel}
            </Button>
          )}
          <MarkButton isMarked={d.isMarked}
                      label={d.attendanceMarkLabel}
                      boxSize={'12'}
                      variant={'outline'}
                      onToggle={d.toggleAttendanceMark}
                      />
        </HStack>
        {ctaLabel && (
          <Text mt={'2'} fontSize={'xs'} color={'fg.muted'} textAlign={'center'}>
            {d.has_ended ? '主催者のページが新しいタブで開きます' : '申し込みと最新の情報は、主催者のページで確認できます'}
          </Text>
        )}
      </Box>
    </>
  );
}

// 広い画面では一覧を隠さず、開いたまま別のカードを押して見比べられるように、
// 背景を覆わないパネルにする(フォーカスも閉じ込めない)。
function SidePanel({ d, triggerRef }: EventDetailPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { closeDetail } = d;
  const [isSwitched] = useState(isEventDetailSwitched);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  const handleClose = useCallback(() => {
    closeDetail();
    triggerRef.current?.focus({ preventScroll: true });
  }, [closeDetail, triggerRef]);

  useEffect(() => {
    // シェアのメニューなどを閉じる Esc では、パネルまで閉じない
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        handleClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleClose]);

  useEffect(() => {
    // 一覧の余白を押したら閉じる。パネルの中から外へ文字をなぞったときなどに閉じないよう、
    // 押し始めた場所で判断し、文字を選択したときも閉じない。
    let hasPressedBlank = false;
    const handlePointerDown = (e: PointerEvent) => {
      hasPressedBlank = e.button === 0 && isBlankArea(e.target);
    };
    const handleClick = (e: MouseEvent) => {
      // スクロールバーを動かしたあとなどは click が来ず、印が残る。キーボードで押したとき
      // (detail 0)やボタンを押したときに、それを余白のクリックと取り違えない。
      if (hasPressedBlank && e.detail !== 0 && isBlankArea(e.target) && (window.getSelection()?.isCollapsed ?? true)) {
        handleClose();
      }
      hasPressedBlank = false;
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('click', handleClick);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('click', handleClick);
    };
  }, [handleClose]);

  return (
    <Flex ref={panelRef}
          as={'section'}
          role={'dialog'}
          aria-label={PANEL_LABEL}
          tabIndex={-1}
          direction={'column'}
          position={'fixed'}
          top={'0'}
          right={'0'}
          bottom={'0'}
          w={PANEL_WIDTH}
          zIndex={'overlay'}
          bg={'bg.surface'}
          borderLeft={'1px solid'}
          borderColor={'border.default'}
          boxShadow={'2xl'}
          _focusVisible={{ outline: 'none' }}
          animation={isSwitched ? `${panelSwitch} 180ms ease-out` : `${panelSlideIn} 240ms cubic-bezier(0.22, 1, 0.36, 1)`}
          sx={{ [REDUCED_MOTION]: { animation: 'none' } }}
          >
      <PanelContent d={d} onClose={handleClose} />
    </Flex>
  );
}

type EventDetailPanelProps = {
  d: EventCardData;
  // 閉じたあとにフォーカスを戻す、カードのボタン
  triggerRef: RefObject<HTMLButtonElement>;
};

export function EventDetailPanel({ d, triggerRef }: EventDetailPanelProps) {
  if (d.isSidePanel) {
    // Portal は中身を少し遅れて描くため、開いたときにフォーカスを移せるよう、外側に置く
    return d.isDetailOpen ? <Portal><SidePanel d={d} triggerRef={triggerRef} /></Portal> : null;
  }
  return (
    <Drawer placement={'bottom'} isOpen={d.isDetailOpen} onClose={d.closeDetail} finalFocusRef={triggerRef}>
      <DrawerOverlay />
      <DrawerContent aria-label={PANEL_LABEL} maxH={'92dvh'} maxW={'40rem !important'} mx={'auto'} borderTopRadius={'2xl'} bg={'bg.surface'} overflow={'hidden'}>
        <PanelContent d={d} onClose={d.closeDetail} />
      </DrawerContent>
    </Drawer>
  );
}
