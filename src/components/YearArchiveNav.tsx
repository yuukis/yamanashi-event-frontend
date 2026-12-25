import { Box, Button, Grid, Heading, Link, Text, Wrap, WrapItem, type BoxProps } from '@chakra-ui/react';
import { ChevronLeftIcon, ChevronRightIcon } from '@chakra-ui/icons';
import { buildYearArchivePath, type YearArchiveFilter } from '../utils/yearArchive';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { FiArrowRight } from 'react-icons/fi';

function listYears(startYear: number, selectedYear: number): number[] {
  const lastYear = Math.max(new Date().getFullYear(), selectedYear);
  const years: number[] = [];
  for (let y = startYear; y <= lastYear; y++) {
    years.push(y);
  }
  return years;
}

// 年別アーカイブの全年へのリンク。年ごとのまとめ(/events)と同じく古い年から並べる。
// 絞り込み中なら、その条件のまま別の年を開く。
export function YearArchiveNav({ startYear, selectedYear, yearFilter }: { startYear: number; selectedYear: number; yearFilter?: YearArchiveFilter }) {
  return (
    // 押せるのは中の年だけなので、枠線のない淡い地で囲む(押せない囲みは淡い地の約束)。
    // 年のピルは白い地に枠なので、淡い地の上で押せるものとして見える
    <Box as={'nav'} aria-label={'年別アーカイブ'} bg={'bg.tint'} borderRadius={'xl'} p={'4'}>
      <Heading as={'h2'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'} mb={'3'}>年別アーカイブ</Heading>
      <Wrap spacing={'1.5'}>
        {listYears(startYear, selectedYear).map((year) => {
          const isSelected = year === selectedYear;
          return (
            <WrapItem key={year}>
              <Button as={'a'}
                      href={buildYearArchivePath(year, yearFilter)}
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
            display={'inline-flex'}
            alignItems={'center'}
            gap={'1'}
            mt={'3'}
            fontSize={'sm'}
            fontWeight={'bold'}
            color={'fg.primary'}
            textDecoration={'none'}
            >
        年ごとのまとめを見る <FiArrowRight aria-hidden />
      </Link>
    </Box>
  );
}

// 前年・今の年・翌年を 1 行に並べる年の切り替え。カードの見出しとして使う。
// 前年は左端、翌年は右端に固定する。範囲外の年の側は、形が崩れないよう薄い矢印だけを出す
// (リンクではないため読み上げからは外す)。絞り込み中なら、その条件のまま前年・翌年を開く。
export function YearStepper({ startYear, year, yearFilter, ...boxProps }: { startYear: number; year: number; yearFilter?: YearArchiveFilter } & BoxProps) {
  const lastYear = Math.max(new Date().getFullYear(), year);
  const stepButtonProps = {
    as: 'a' as const,
    size: 'sm',
    variant: 'ghost',
    // サイドバーでは淡い地、スマホでは白いカードの上に置くので、どちらでも見える半透明の色にする
    _hover: { bg: 'bg.ghostHover' },
    _active: { bg: 'bg.ghostActive' },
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
          <Button {...stepButtonProps} href={buildYearArchivePath(year - 1, yearFilter)} leftIcon={<ChevronLeftIcon />}>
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
          <Button {...stepButtonProps} href={buildYearArchivePath(year + 1, yearFilter)} rightIcon={<ChevronRightIcon />}>
            {year + 1}年
          </Button>
        ) : (
          <Box {...placeholderProps}><ChevronRightIcon /></Box>
        )}
      </Box>
    </Grid>
  );
}
