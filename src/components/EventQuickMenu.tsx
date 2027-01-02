import { useRef } from 'react';
import type { ReactElement, RefObject } from 'react';
import { Box, Button, Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerOverlay, HStack, IconButton, Stack, Text, useToast } from '@chakra-ui/react';
import { Star, StarFill } from '@chakra-icons/bootstrap';
import { FaXTwitter } from 'react-icons/fa6';
import { FiExternalLink, FiLink, FiShare2, FiX } from 'react-icons/fi';
import { copyEventLink } from '../utils/copyEventLink';
import { formatEventPeriod, getEventCtaLabel } from '../utils/eventDetail';
import { buildEventShareUrl, buildXShareUrl, isNativeShareSupported, shareEventViaNativeShare, toEventShareContext } from '../utils/share';
import { notifyEventMarked } from '../utils/markFeedback';
import { sendMenuMetric, sendOutboundMetric } from '../utils/metrics';
import type { EventCardData } from './useEventBodyData';

type EventQuickMenuProps = {
  d: EventCardData;
  isOpen: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement>;
};

// カードの長押しで開くメニュー。詳細を読まずにすぐ済ませたい操作だけを置く。
// 地図やコミュニティなど、読みながら使うものは詳細パネルにある。
export function EventQuickMenu({ d, isOpen, onClose, triggerRef }: EventQuickMenuProps) {
  const toast = useToast();
  // 長押しで開いた直後に「閉じる」へ枠が付いて目立たないよう、メニュー全体にフォーカスを置く
  const contentRef = useRef<HTMLElement>(null);

  const renderItem = (label: string, icon: ReactElement, onSelect: () => void) => (
    <Button key={label}
            variant={'ghost'}
            justifyContent={'flex-start'}
            h={'3.25rem'}
            px={'3'}
            fontWeight={'medium'}
            color={'fg.default'}
            leftIcon={<Box as={'span'} display={'inline-flex'} mr={'1'} color={'fg.muted'}>{icon}</Box>}
            onClick={() => {
              onSelect();
              onClose();
            }}
            >
      {label}
    </Button>
  );

  return (
    <Drawer placement={'bottom'} isOpen={isOpen} onClose={onClose} initialFocusRef={contentRef} finalFocusRef={triggerRef}>
      <DrawerOverlay />
      <DrawerContent ref={contentRef} maxW={'30rem !important'} mx={'auto'} borderTopRadius={'2xl'} bg={'bg.surface'} sx={{ WebkitTouchCallout: 'none' }}>
        <DrawerHeader pl={'5'} pr={'2'} pt={'3'} pb={'3'} borderBottom={'1px solid'} borderColor={'border.default'}>
          <HStack align={'flex-start'} spacing={'2'}>
            <Box flex={'1'} minW={0} pt={'1'}>
              <Text fontSize={'md'} fontWeight={'bold'} lineHeight={'1.4'} noOfLines={2}>{d.title}</Text>
              <Text mt={'0.5'} fontSize={'sm'} fontWeight={'normal'} color={'fg.muted'}>{formatEventPeriod(d.start_date, d.end_date)}</Text>
            </Box>
            <IconButton aria-label={'メニューを閉じる'} icon={<FiX />} variant={'ghost'} color={'fg.muted'} fontSize={'xl'} boxSize={'2.75rem'} onClick={onClose} />
          </HStack>
        </DrawerHeader>
        <DrawerBody px={'2'} pt={'2'} pb={'calc(1rem + env(safe-area-inset-bottom))'}>
          <Stack spacing={'0'}>
            {renderItem(d.attendanceMarkLabel, d.isMarked ? <StarFill /> : <Star />, () => {
              if (!d.isMarked) {
                notifyEventMarked();
                sendMenuMetric('mark', d.event);
              }
              d.toggleAttendanceMark();
            })}
            {isNativeShareSupported()
              ? renderItem(d.nativeShareLabel, <FiShare2 />, () => { sendMenuMetric('share', d.event, 'native'); void shareEventViaNativeShare(d.event, toast); })
              : [
                renderItem('X(Twitter)でシェア', <FaXTwitter />, () => { sendMenuMetric('share', d.event, 'x'); window.open(buildXShareUrl(toEventShareContext(d.event))); }),
                renderItem('リンクをコピー', <FiLink />, () => { sendMenuMetric('share', d.event, 'copy'); void copyEventLink(buildEventShareUrl(d.event.uid), toast); }),
              ]}
            {d.event_url && renderItem(getEventCtaLabel(d.is_closed), <FiExternalLink />, () => {
              sendOutboundMetric('menu', 'button', d.event);
              window.open(d.event_url, '_blank', 'noopener');
            })}
          </Stack>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
