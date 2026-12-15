import { useMemo, useState, useSyncExternalStore } from 'react';
import { Box, Flex, Text, Button, IconButton } from '@chakra-ui/react';
import { CloseIcon, StarIcon } from '@chakra-ui/icons';
import { FiArrowRight } from 'react-icons/fi';
import { getMarkedEventsSnapshot, subscribeMarkedEvents } from '../utils/markedEventsStore';
import { buildRecapPath, isRecapTargetEvent } from '../utils/recap';
import type { ApiEvent } from '../types/events';

type RecapReturnBarProps = {
  year: number;
  events: ApiEvent[];
  onClose: () => void;
};

export function RecapReturnBar({ year, events, onClose }: RecapReturnBarProps) {
  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const [now] = useState(() => new Date());
  const markedCount = useMemo(
    () => events.filter((event) => event.uid in markedEventsData.records && isRecapTargetEvent(event, now)).length,
    [events, markedEventsData, now],
  );

  return (
    <Box position={'fixed'}
         left={0}
         right={0}
         bottom={{base: '3', md: '6'}}
         px={'3'}
         zIndex={'sticky'}
         pointerEvents={'none'}
         >
      <Flex maxW={'640px'}
            mx={'auto'}
            align={'center'}
            gap={'3'}
            px={{base: '4', md: '5'}}
            py={'3'}
            borderRadius={'2xl'}
            bg={'#0b0d1a'}
            color={'white'}
            boxShadow={'0 12px 40px rgba(0, 0, 0, 0.35)'}
            border={'1px solid rgba(255, 255, 255, 0.12)'}
            pointerEvents={'auto'}
            role={'region'}
            aria-label={`${year}年のふりかえり`}
            >
        <Flex align={'center'} gap={'1'} color={'#ffd36e'} fontWeight={'bold'} flexShrink={0}>
          <StarIcon boxSize={'4'} />
          <Text fontSize={'lg'} aria-live={'polite'}>{markedCount}</Text>
        </Flex>
        <Text flex={1} minW={0} fontSize={{base: 'xs', md: 'sm'}} lineHeight={'short'}>
          参加したイベントに★をつけて、ふりかえりに戻りましょう
        </Text>
        <Button as={'a'}
                href={buildRecapPath(year)}
                size={'sm'}
                flexShrink={0}
                borderRadius={'full'}
                bgGradient={'linear(to-r, #ffb36e, #ff6e61)'}
                color={'white'}
                _hover={{ bgGradient: 'linear(to-r, #ffc08a, #ff8579)' }}
                rightIcon={<FiArrowRight />}
                >
          ふりかえる
        </Button>
        <IconButton aria-label={'閉じる'}
                    icon={<CloseIcon boxSize={'2.5'} />}
                    size={'xs'}
                    variant={'ghost'}
                    color={'whiteAlpha.700'}
                    _hover={{ bg: 'whiteAlpha.200', color: 'white' }}
                    onClick={onClose}
                    />
      </Flex>
    </Box>
  );
}
