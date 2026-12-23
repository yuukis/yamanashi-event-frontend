import { useRef, type ReactNode } from 'react';
import {
  Box,
  Button,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  Heading,
  IconButton,
  SimpleGrid,
  Skeleton,
  Text,
  useDisclosure,
  type IconButtonProps,
} from '@chakra-ui/react';
import { FiCalendar } from 'react-icons/fi';
import { SurfaceCard } from './PageLayout';
import { buildMonthIndex } from '../utils/monthIndex';

type MonthIndexProps = {
  year: number;
  events: { started_at: string }[];
  isLoading: boolean;
  onMonthActivate: (firstDateKey: string) => void;
};

function MonthIndexGrid({ year, events, isLoading, onMonthActivate }: MonthIndexProps) {
  const entries = buildMonthIndex(events, year);

  return (
    <SimpleGrid columns={4} spacing={'1.5'}>
      {entries.map(({ month, count, firstDateKey }) => (
        isLoading ? (
          <Skeleton key={month} h={'3.25rem'} borderRadius={'md'} />
        ) : (
          <Button key={month}
                  variant={'ghost'}
                  h={'auto'}
                  py={'2'}
                  flexDirection={'column'}
                  fontWeight={'normal'}
                  isDisabled={firstDateKey === null}
                  aria-label={`${month}月(${count}件)へ移動`}
                  onClick={() => firstDateKey && onMonthActivate(firstDateKey)}
                  >
            <Text as={'span'} fontSize={'sm'} fontWeight={'bold'} color={'fg.default'}>{month}月</Text>
            <Text as={'span'} fontSize={'xs'} color={count > 0 ? 'fg.muted' : 'fg.faint'}>{count}件</Text>
          </Button>
        )
      ))}
    </SimpleGrid>
  );
}

// サイドバーに置く常設版(lg 以上)。header を渡すと、カードの見出し行として上に区切って置く。
export function MonthIndexPanel({ header, ...props }: MonthIndexProps & { header?: ReactNode }) {
  return (
    <SurfaceCard p={'0'} overflow={'hidden'}>
      {header && (
        <Box p={'2'} borderBottom={'1px solid'} borderColor={'border.default'}>
          {header}
        </Box>
      )}
      <Box as={'nav'} aria-label={`${props.year}年の月別インデックス`} p={'4'}>
        <Heading as={'h2'} size={'xs'} color={'fg.secondary'} mb={'3'}>月から探す</Heading>
        <MonthIndexGrid {...props} />
      </Box>
    </SurfaceCard>
  );
}

// サイドバーが出ない幅で使う、見出しバーのボタン + 下から出るパネル版。
export function MonthIndexButton({ year, events, isLoading, onMonthActivate, ...buttonProps }: MonthIndexProps & Omit<IconButtonProps, 'aria-label'>) {
  const { isOpen, onOpen, onClose } = useDisclosure();
  // パネルを開いている間はページのスクロールが止められているため、
  // 選んだ月へのジャンプはパネルが閉じきってから行う。
  const pendingDateKeyRef = useRef<string | null>(null);

  const handleCloseComplete = () => {
    const dateKey = pendingDateKeyRef.current;
    pendingDateKeyRef.current = null;
    if (dateKey) {
      onMonthActivate(dateKey);
    }
  };

  return (
    <>
      <IconButton aria-label={'月から探す'}
                  icon={<FiCalendar />}
                  size={'sm'}
                  variant={'outline'}
                  bg={'bg.surface'}
                  borderRadius={'full'}
                  borderColor={'border.strong'}
                  color={'fg.secondary'}
                  isDisabled={isLoading}
                  onClick={onOpen}
                  {...buttonProps}
                  />
      <Drawer placement={'bottom'} isOpen={isOpen} onClose={onClose} onCloseComplete={handleCloseComplete}>
        <DrawerOverlay />
        <DrawerContent borderTopRadius={'xl'}>
          <DrawerCloseButton />
          <DrawerHeader borderBottomWidth={'1px'} fontSize={'md'}>{year}年 月から探す</DrawerHeader>
          <DrawerBody pb={'8'} pt={'4'}>
            <MonthIndexGrid year={year}
                            events={events}
                            isLoading={isLoading}
                            onMonthActivate={(dateKey) => {
                              pendingDateKeyRef.current = dateKey;
                              onClose();
                            }}
                            />
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </>
  );
}
