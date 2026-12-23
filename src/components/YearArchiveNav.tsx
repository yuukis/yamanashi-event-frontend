import { Box, Button, Flex, Heading, Link, Wrap, WrapItem, type BoxProps } from '@chakra-ui/react';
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

// 前年・翌年への移動ボタン。前年は左端、翌年は右端に固定し、範囲外の年の側は空けておく。
// 片側だけの年でも位置が動かないよう、ボタンは左右の枠に入れて両端へ寄せる。
export function YearStepper({ startYear, year, ...boxProps }: { startYear: number; year: number } & BoxProps) {
  const lastYear = Math.max(new Date().getFullYear(), year);
  const stepButtonProps = {
    as: 'a' as const,
    size: 'sm',
    variant: 'outline',
    bg: 'bg.surface',
    borderRadius: 'full',
    fontWeight: 'normal',
    borderColor: 'border.strong',
    color: 'fg.secondary',
    sx: { fontVariantNumeric: 'tabular-nums' },
  };

  return (
    <Flex as={'nav'} aria-label={'前年・翌年'} justify={'space-between'} align={'center'} gap={'2'} {...boxProps}>
      <Box>
        {year > startYear && (
          <Button {...stepButtonProps} href={buildYearPath(year - 1)} leftIcon={<ChevronLeftIcon />}>
            {year - 1}年
          </Button>
        )}
      </Box>
      <Box>
        {year < lastYear && (
          <Button {...stepButtonProps} href={buildYearPath(year + 1)} rightIcon={<ChevronRightIcon />}>
            {year + 1}年
          </Button>
        )}
      </Box>
    </Flex>
  );
}
