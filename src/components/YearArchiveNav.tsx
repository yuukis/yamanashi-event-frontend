import { Box, Button, Grid, Heading, Link, Text, Wrap, WrapItem, type BoxProps } from '@chakra-ui/react';
import { ChevronLeftIcon, ChevronRightIcon } from '@chakra-ui/icons';
import { SurfaceCard } from './PageLayout';

// 年を切り替えたらページの先頭(見出しと草)から見せるため、アンカーは付けない
function buildYearPath(year: number): string {
  return `/events/${year}`;
}

function listYears(startYear: number, selectedYear: number): number[] {
  const lastYear = Math.max(new Date().getFullYear(), selectedYear);
  const years: number[] = [];
  for (let y = lastYear; y >= startYear; y--) {
    years.push(y);
  }
  return years;
}

// 年別アーカイブの全年へのリンク。新しい年から並べる。
export function YearArchiveNav({ startYear, selectedYear }: { startYear: number; selectedYear: number }) {
  return (
    <SurfaceCard as={'nav'} aria-label={'年別アーカイブ'} p={'4'}>
      <Heading as={'h2'} size={'xs'} color={'fg.secondary'} mb={'3'}>年別アーカイブ</Heading>
      <Wrap spacing={'1.5'}>
        {listYears(startYear, selectedYear).map((year) => {
          const isSelected = year === selectedYear;
          return (
            <WrapItem key={year}>
              <Button as={'a'}
                      href={buildYearPath(year)}
                      size={'sm'}
                      borderRadius={'full'}
                      fontWeight={'normal'}
                      variant={'outline'}
                      bg={isSelected ? 'bg.inverted' : 'bg.surface'}
                      color={isSelected ? 'fg.inverted' : 'fg.secondary'}
                      borderColor={isSelected ? 'bg.inverted' : 'border.strong'}
                      _hover={{ bg: isSelected ? 'bg.invertedHover' : 'bg.subtle' }}
                      aria-current={isSelected ? 'page' : undefined}
                      >
                {year}
              </Button>
            </WrapItem>
          );
        })}
      </Wrap>
      <Link href={'/events'}
            display={'inline-block'}
            mt={'3'}
            fontSize={'sm'}
            fontWeight={'bold'}
            color={'fg.primary'}
            textDecoration={'none'}
            >
        年ごとのまとめを見る →
      </Link>
    </SurfaceCard>
  );
}

// 前年・今の年・翌年を 1 行に並べる年の切り替え。カードの見出しとして使う。
// 前年は左端、翌年は右端に固定する。範囲外の年の側は、形が崩れないよう薄い矢印だけを出す
// (リンクではないため読み上げからは外す)。
export function YearStepper({ startYear, year, ...boxProps }: { startYear: number; year: number } & BoxProps) {
  const lastYear = Math.max(new Date().getFullYear(), year);
  const stepButtonProps = {
    as: 'a' as const,
    size: 'sm',
    variant: 'ghost',
    fontWeight: 'normal',
    color: 'fg.muted',
    px: '2.5',
    sx: { fontVariantNumeric: 'tabular-nums' },
  };
  const placeholderProps = {
    'aria-hidden': true,
    display: 'inline-flex',
    alignItems: 'center',
    h: '8', // size="sm" のボタンと同じ高さにして、矢印の上下位置をそろえる
    px: '2.5',
    color: 'fg.faint',
  };

  return (
    <Grid as={'nav'}
          aria-label={'前年・翌年'}
          templateColumns={'minmax(0, 1fr) auto minmax(0, 1fr)'}
          alignItems={'center'}
          {...boxProps}
          >
      <Box justifySelf={'start'}>
        {year > startYear ? (
          <Button {...stepButtonProps} href={buildYearPath(year - 1)} leftIcon={<ChevronLeftIcon />}>
            {year - 1}年
          </Button>
        ) : (
          <Box {...placeholderProps}><ChevronLeftIcon /></Box>
        )}
      </Box>
      <Text as={'span'}
            fontSize={'lg'}
            fontWeight={'bold'}
            color={'fg.default'}
            sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
        {year}年
      </Text>
      <Box justifySelf={'end'}>
        {year < lastYear ? (
          <Button {...stepButtonProps} href={buildYearPath(year + 1)} rightIcon={<ChevronRightIcon />}>
            {year + 1}年
          </Button>
        ) : (
          <Box {...placeholderProps}><ChevronRightIcon /></Box>
        )}
      </Box>
    </Grid>
  );
}
