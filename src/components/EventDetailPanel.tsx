import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Box, Drawer, DrawerContent, DrawerOverlay, Flex, HStack, Heading, IconButton, Portal, Text } from '@chakra-ui/react';
import { FiX } from 'react-icons/fi';
import { REDUCED_MOTION, panelSlideIn, panelSwitch } from '../utils/animations';
import { isEventDetailSwitched } from '../utils/eventDetailStore';
import { EventImage, EventImageFrame } from './EventImage';
import { EventDetailAbout, EventDetailActions, EventDetailInfo, EventDetailLinks, EventKeywords, EventShareAction, EventStatusBadge } from './EventDetailParts';
import type { EventCardData } from './useEventBodyData';
import { useSwipeDownToClose } from './useSwipeDownToClose';
import { metricSurfaceProps } from '../utils/metrics';

const PANEL_LABEL = 'イベントの詳細';
const PANEL_WIDTH = '440px';

// 押すとそれぞれの動きをするもの。ここを押したときはパネルを閉じない。
// カードは、押すとパネルの中身を切り替える。portal は吹き出しやメニューなど。
const NOT_BLANK_SELECTOR = 'a, button, input, select, textarea, label, summary, [role="button"], [role="dialog"], [data-event-card], .chakra-portal';

function isBlankArea(target: EventTarget | null): boolean {
  return target instanceof Element && !target.closest(NOT_BLANK_SELECTOR);
}

function PanelContent({ d, onClose }: { d: EventCardData; onClose: () => void }) {
  const [isImageFailed, setIsImageFailed] = useState(false);
  const { event } = d;

  return (
    <>
      {/* 計測(#158)の面の印は、上の帯・本文・下の帯のそれぞれに付ける(帯のシェアも、パネルの操作として数える) */}
      <Box flexShrink={0} {...metricSurfaceProps('panel', event)}>
        {!d.isSidePanel && <Box w={'10'} h={'1'} mt={'2'} mx={'auto'} borderRadius={'full'} bg={'bg.strong'} aria-hidden />}
        <Flex align={'center'}
              justify={'space-between'}
              pl={{ base: '5', md: '7' }}
              pr={{ base: '2', md: '4' }}
              py={{ base: '0', md: '2' }}
              borderBottom={{ md: '1px solid' }}
              borderColor={{ md: 'border.subtle' }}
              >
          <EventStatusBadge d={d} />
          <HStack spacing={'0'}>
            <EventShareAction d={d} />
            <IconButton aria-label={'詳細を閉じる'} icon={<FiX />} variant={'ghost'} color={'fg.muted'} fontSize={'xl'} onClick={onClose} />
          </HStack>
        </Flex>
      </Box>

      <Box flex={'1'} minH={0} overflowY={'auto'} overscrollBehavior={'contain'} {...metricSurfaceProps('panel', event)} px={{ base: '5', md: '7' }} pt={{ base: '1', md: '5' }} pb={'4'}>
        {event.image_url && !isImageFailed && (
          // 説明文が最初の画面に入るよう、画像は低めにおさえる
          <EventImageFrame href={d.event_url} h={{ base: '7.5rem', md: '10rem' }} mb={'4'} borderRadius={'lg'}>
            <EventImage src={event.image_url} onError={() => setIsImageFailed(true)} />
          </EventImageFrame>
        )}
        <Heading as={'h2'} fontSize={'xl'} lineHeight={'1.4'} color={'fg.default'} overflowWrap={'anywhere'}>
          {d.title}
        </Heading>
        {d.sub_title && <Text mt={'1'} fontSize={'15px'} color={'fg.muted'}>{d.sub_title}</Text>}
        {d.keywords.length > 0 && (
          <Box mt={'3'}>
            <EventKeywords d={d} />
          </Box>
        )}
        {/* イベントのページと同じく、申し込みに要る情報(日時・場所・主催・人数)を淡い地でひとまとめにし、
            題名・情報・説明文の塊の違いが一目で分かるようにする */}
        <Box mt={'5'} bg={'bg.tint'} borderRadius={'xl'} px={'4'} py={'4'}>
          <EventDetailInfo d={d} />
        </Box>
        {/* 囲みの端がそのまま区切りになるので、線は引かず余白だけで分ける */}
        <Box mt={'8'}>
          <EventDetailAbout d={d} headingAs={'h3'} />
        </Box>
        <Box mt={'3'} pt={'1'} borderTop={'1px solid'} borderColor={'border.default'}>
          <EventDetailLinks d={d} />
        </Box>
      </Box>

      <Box flexShrink={0}
           {...metricSurfaceProps('panel', event)}
           px={{ base: '5', md: '7' }}
           pt={'3'}
           pb={'calc(1rem + env(safe-area-inset-bottom))'}
           borderTop={'1px solid'}
           borderColor={'border.default'}
           >
        <EventDetailActions d={d} />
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
  const swipeRef = useSwipeDownToClose(d.isDetailOpen, d.closeDetail);
  if (d.isSidePanel) {
    // Portal は中身を少し遅れて描くため、開いたときにフォーカスを移せるよう、外側に置く
    return d.isDetailOpen ? <Portal><SidePanel d={d} triggerRef={triggerRef} /></Portal> : null;
  }
  return (
    <Drawer placement={'bottom'} isOpen={d.isDetailOpen} onClose={d.closeDetail} finalFocusRef={triggerRef}>
      <DrawerOverlay />
      <DrawerContent ref={swipeRef} aria-label={PANEL_LABEL} maxH={'92dvh'} maxW={'40rem !important'} mx={'auto'} borderTopRadius={'2xl'} bg={'bg.surface'} overflow={'hidden'}>
        <PanelContent d={d} onClose={d.closeDetail} />
      </DrawerContent>
    </Drawer>
  );
}
