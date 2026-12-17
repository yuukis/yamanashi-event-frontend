import { Button, Heading, SimpleGrid, Skeleton, Text } from '@chakra-ui/react';
import { SurfaceCard } from './PageLayout';
import { buildMonthIndex } from '../utils/monthIndex';

type MonthIndexPanelProps = {
  year: number;
  events: { started_at: string }[];
  isLoading: boolean;
  onMonthActivate: (firstDateKey: string) => void;
};

export function MonthIndexPanel({ year, events, isLoading, onMonthActivate }: MonthIndexPanelProps) {
  const entries = buildMonthIndex(events, year);

  return (
    <SurfaceCard as={'nav'} aria-label={`${year}年の月別インデックス`} p={'4'}>
      <Heading as={'h2'} size={'xs'} color={'gray.700'} mb={'3'}>月から探す</Heading>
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
              <Text as={'span'} fontSize={'sm'} fontWeight={'bold'} color={'gray.800'}>{month}月</Text>
              <Text as={'span'} fontSize={'xs'} color={count > 0 ? 'gray.600' : 'gray.400'}>{count}件</Text>
            </Button>
          )
        ))}
      </SimpleGrid>
    </SurfaceCard>
  );
}
