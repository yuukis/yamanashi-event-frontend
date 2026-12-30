import type { ReactNode } from 'react';
import { Box, Container, DarkMode, Flex, Heading, Image, LightMode, Link, Text, type BoxProps } from '@chakra-ui/react';
import { PiCardsThreeFill } from 'react-icons/pi';
import icon from '../assets/images/icon.png';
import '../introCard.css';
import { VOICE_HEADING_PROPS, VOICE_TEXT_PROPS } from '../voiceText';
import { SITE_NAME } from '../utils/site';

const STAGE_MAX_W = '30rem';

// 自己紹介カードのページの舞台。ふだんのサイトとは別の見た目にし、端末のライト・ダークに関係なく
// いつも同じ夜空の色にする(Chakra の部品はダークの見た目)。上の帯からはサイトのトップへ戻れる
export function IntroCardStage({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <DarkMode>
      <Box className={'ic-stage'} data-theme={'dark'} color={'fg.default'} display={'flex'} flexDirection={'column'}>
        <Box className={'ic-glow'} aria-hidden><span /><span /><span /></Box>
        <Box className={'ic-twinkle'} aria-hidden />
        <Box as={'header'} className={'ic-content'} px={'4'} py={'3'}>
          <Link href={'/'} display={'inline-flex'} alignItems={'center'} gap={'2'} color={'whiteAlpha.800'} textDecoration={'none'} _hover={{ color: 'white' }} fontSize={'sm'}>
            <Image src={icon} boxSize={'6'} alt={''} />
            {SITE_NAME}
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
