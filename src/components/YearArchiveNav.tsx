import { Button, HStack, Heading, Link, Wrap, WrapItem } from '@chakra-ui/react';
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

// 前年・翌年への移動ボタン。範囲外の年はリンクにせず、同じ幅の見えない枠だけ残す。
// 年を行き来してもボタンの位置が動かないよう、枠は常に 2 つ並べ、数字も等幅にする。
export function YearStepper({ startYear, year }: { startYear: number; year: number }) {
  const lastYear = Math.max(new Date().getFullYear(), year);
  const stepButtonProps = {
    size: 'sm',
    variant: 'outline',
    bg: 'bg.surface',
    borderRadius: 'full',
    fontWeight: 'normal',
    borderColor: 'border.strong',
    color: 'fg.secondary',
    sx: { fontVariantNumeric: 'tabular-nums' },
  };
  const placeholderProps = {
    as: 'span' as const,
    visibility: 'hidden' as const,
    'aria-hidden': true,
    tabIndex: -1,
  };

  return (
    <HStack spacing={'2'} flexShrink={0}>
      {year > startYear ? (
        <Button {...stepButtonProps} as={'a'} href={buildYearPath(year - 1)} leftIcon={<ChevronLeftIcon />}>
          {year - 1}年
        </Button>
      ) : (
        <Button {...stepButtonProps} {...placeholderProps} leftIcon={<ChevronLeftIcon />}>
          {year - 1}年
        </Button>
      )}
      {year < lastYear ? (
        <Button {...stepButtonProps} as={'a'} href={buildYearPath(year + 1)} rightIcon={<ChevronRightIcon />}>
          {year + 1}年
        </Button>
      ) : (
        <Button {...stepButtonProps} {...placeholderProps} rightIcon={<ChevronRightIcon />}>
          {year + 1}年
        </Button>
      )}
    </HStack>
  );
}
