import type { ReactNode } from 'react';
import { Box, Container, DarkMode, Flex, Heading, Image, LightMode, Link, Text, type BoxProps } from '@chakra-ui/react';
import { PiCardsThreeFill } from 'react-icons/pi';
import icon from '../assets/images/icon.png';
import '../introCard.css';
import { VOICE_HEADING_PROPS, VOICE_TEXT_PROPS } from '../voiceText';
import { SITE_NAME_EMPHASIS, SITE_NAME_REST } from '../utils/site';
import { getCardEventDateParts } from '../utils/introCard';
import { DayOfWeek } from './DayOfWeek';

const STAGE_MAX_W = '30rem';

// 自己紹介カードのページの舞台。ふだんのサイトとは別の見た目にし、端末のライト・ダークに関係なく
// いつも同じ夜空の色にする(Chakra の部品はダークの見た目)。上の帯からはサイトのトップへ戻れる
export function IntroCardStage({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <DarkMode>
      <Box className={'ic-stage'} data-theme={'dark'} color={'fg.default'} display={'flex'} flexDirection={'column'}>
        <Box className={'ic-glow'} aria-hidden><span /><span /><span /></Box>
        <Box className={'ic-twinkle'} aria-hidden />
        <Box as={'header'} className={'ic-content'} px={'4'} py={'0.5'}>
          {/* 押せる高さはスマホで押しやすい 44px にする(見た目の大きさと位置は変えない) */}
          <Link href={'/'} display={'inline-flex'} alignItems={'center'} gap={'2'} minH={'2.75rem'} color={'whiteAlpha.800'} textDecoration={'none'} _hover={{ color: 'white' }} fontSize={'sm'}>
            <Image src={icon} boxSize={'6'} alt={''} />
            {/* サイトのほかの頭の帯と同じく、地域の名前(Yamanashi)だけ太字 */}
            <span><strong>{SITE_NAME_EMPHASIS}</strong>{SITE_NAME_REST}</span>
          </Link>
        </Box>
        <Container className={'ic-content'} maxW={STAGE_MAX_W} px={'4'} pt={{ base: '2', md: '6' }} pb={'16'} flex={'1'}>
          {children}
        </Container>
        {footer && (
          <Box as={'footer'} className={'ic-content'} px={'4'} pb={'10'}>
            {footer}
          </Box>
        )}
      </Box>
    </DarkMode>
  );
}

// 舞台の見出し
export function StageHeading({ children, as = 'h1', className = 'ic-rise' }: { children: ReactNode; as?: 'h1' | 'h2'; className?: string }) {
  return (
    <Heading as={as} className={className} fontSize={{ base: '2xl', md: '3xl' }} {...VOICE_HEADING_PROPS} color={'white'} textAlign={'center'} letterSpacing={'0.02em'}>
      {children}
    </Heading>
  );
}

// 舞台の小さな文(見出しの下に添える)
export function StageNote({ children }: { children: ReactNode }) {
  return (
    <Text className={'ic-rise'} fontSize={'sm'} {...VOICE_TEXT_PROPS} fontWeight={'medium'} color={'whiteAlpha.800'} textAlign={'center'}>
      {children}
    </Text>
  );
}

type PaperCardProps = BoxProps & {
  children: ReactNode;
  // 上の帯の高さ。アイコンを帯に半分かける
  bandHeight?: string;
};

// 白い紙のカード。舞台がダークでも、中はいつもライトの見た目にする
export function PaperCard({ children, bandHeight = '14', className, ...rest }: PaperCardProps) {
  return (
    <LightMode>
      <Box data-theme={'light'}
           className={['ic-paper', className].filter(Boolean).join(' ')}
           bg={'white'}
           color={'fg.default'}
           borderRadius={'2xl'}
           boxShadow={'0 24px 60px rgba(5, 4, 25, 0.55), 0 2px 8px rgba(5, 4, 25, 0.3)'}
           overflow={'hidden'}
           {...rest}
           >
        <Box className={'ic-band'} h={bandHeight} aria-hidden />
        <Box px={{ base: '4', md: '5' }} pb={{ base: '4', md: '5' }}>
          {children}
        </Box>
      </Box>
    </LightMode>
  );
}

// カードの中の見出し。色の点と、数(2/5)
export function PaperSectionLabel({ children, count, max }: { children: string; count?: number; max?: number }) {
  return (
    <Flex align={'center'} gap={'2'}>
      <Box boxSize={'2'} borderRadius={'full'} className={'ic-band'} flexShrink={0} aria-hidden />
      <Heading as={'h2'} fontSize={'xs'} fontWeight={'bold'} color={'fg.muted'} letterSpacing={'0.04em'}>{children}</Heading>
      {count !== undefined && max !== undefined && (
        <Text as={'span'} fontSize={'xs'} fontWeight={'bold'} color={'fg.subtle'} aria-label={`${count}件(${max}件まで)`}>
          {count}/{max}
        </Text>
      )}
    </Flex>
  );
}

const BURST_COLORS = ['#ff9a8b', '#ffd166', '#9b7bff', '#4abfe3', '#ff7eb3', '#a5de8c'];

// もらったときに、カードのまわりにはじける光。読み上げには出さない
export function CardBurst() {
  return (
    <Box className={'ic-burst'} aria-hidden>
      {Array.from({ length: 14 }, (_, index) => (
        <span key={index}
              style={{
                ['--ic-angle' as string]: `${(360 / 14) * index}deg`,
                ['--ic-distance' as string]: `${110 + (index % 3) * 35}px`,
                ['--ic-burst-color' as string]: BURST_COLORS[index % BURST_COLORS.length],
                borderRadius: index % 2 === 0 ? '50%' : '2px',
              }}
              />
      ))}
    </Box>
  );
}

// 舞台の上の知らせ(QR を出せなかったときなど)
export function StageAlert({ children }: { children: ReactNode }) {
  return <Text role={'alert'} fontSize={'sm'} fontWeight={'bold'} color={'#ffc2b8'} textAlign={'center'}>{children}</Text>;
}

// もらったカード(カードの束)の印
export function CardStackIcon({ size = 18 }: { size?: number }) {
  return <PiCardsThreeFill aria-hidden size={size} />;
}

// 会の日付。トップページのイベントカード(コンパクト)と同じ字: 年(今年でないときだけ)の下に、月/日(Nunito)と曜日を横に並べる。
// 右に並ぶイベント名(sm・lineHeight short)と、1行目の高さをそろえる
// time: 月/日の下に小さく出す開始時刻(参加中のイベントを選ぶ画面)
export function IntroCardEventDate({ startedAt, now, time }: { startedAt: string; now: Date; time?: string }) {
  const { year, month, day, dayOfWeek } = getCardEventDateParts(startedAt, now);
  return (
    <Box w={'4.75rem'} flexShrink={0} color={'fg.default'} sx={{ fontVariantNumeric: 'tabular-nums' }} data-testid={'card-event-date'}>
      {/* 年の字の上端を、右のイベント名の1行目の字の上端にそろえる(実測で 1.5px 高かった) */}
      {year && <Text fontSize={'xs'} color={'fg.muted'} lineHeight={'1'} pt={'1.5px'} mb={'0.5'}>{year}年</Text>}
      <Text lineHeight={'short'} fontSize={'sm'} whiteSpace={'nowrap'}>
        <Text as={'span'} fontSize={'lg'} fontFamily={'date'} fontWeight={'extrabold'} letterSpacing={'tight'} lineHeight={'1'}>
          {month}
          <Text as={'span'} fontFamily={'body'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
          {day}
        </Text>
        <Text as={'span'} fontSize={'xs'} color={'fg.muted'} ml={'1'}><DayOfWeek dayOfWeek={dayOfWeek} /></Text>
      </Text>
      {time && <Text fontSize={'xs'} color={'fg.muted'} lineHeight={'1'} mt={'1'}>{time}〜</Text>}
    </Box>
  );
}
