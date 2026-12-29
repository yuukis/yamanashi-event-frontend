import { Box } from '@chakra-ui/react';
import type { BoxProps } from '@chakra-ui/react';

// 富士山の影絵。フッター(画面幅いっぱい)の右下に置き、フッターの文字より奥(背景の手前)に敷く。
// 画面に固定すると本文と重なって読みにくくなるので、フッターの中だけに収める。
// 親(フッター)が `position: relative`、ページが `isolation: isolate` を持っていることが前提。
export function FujiBackdrop(props: BoxProps) {
  return (
    <Box position={'absolute'}
         right={'0'}
         bottom={'0'}
         zIndex={-1}
         w={{ base: '280px', md: '400px' }}
         maxW={'70vw'}
         pointerEvents={'none'}
         aria-hidden
         data-testid={'fuji-backdrop'}
         {...props}
         >
      <svg viewBox={'0 0 600 210'} width={'100%'} style={{ display: 'block', height: 'auto' }} focusable={'false'}>
        <defs>
          <clipPath id={'fuji-backdrop-mountain'}>
            <path d={FUJI_PATH} />
          </clipPath>
        </defs>
        <path d={FUJI_PATH} style={{ fill: 'var(--chakra-colors-fuji-mountain)' }} />
        <path d={SNOW_PATH} style={{ fill: 'var(--chakra-colors-fuji-snow)' }} clipPath={'url(#fuji-backdrop-mountain)'} />
      </svg>
    </Box>
  );
}

// 裾野が広がる稜線と、山頂の小さな凹凸
const FUJI_PATH = 'M0,210 C110,192 190,140 246,66 L262,56 L276,60 L290,52 L304,57 L318,53 L338,64 C392,138 480,190 600,210 Z';
// 山頂から筋状に垂れる雪
const SNOW_PATH = 'M230,40 L370,40 L370,84 L356,78 L346,98 L334,82 L322,104 L310,84 L298,100 L286,82 L272,104 L262,84 L250,96 L240,80 L230,88 Z';
