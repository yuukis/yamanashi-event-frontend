import { Box, Image, Text, type BoxProps } from '@chakra-ui/react';
import { useLogoBackground } from '../utils/logoBackground';
import { getGroupInitial, getInitialFontSize, getLogoPadding, getLogoRadius } from '../utils/communityLogo';

type Breakpoint = 'base' | 'sm' | 'md' | 'lg';
// 枠の一辺(px)。画面幅で変えるときは { base: 32, md: 40 } のように渡す
export type CommunityLogoSize = number | Partial<Record<Breakpoint, number>>;

type CommunityLogoProps = Omit<BoxProps, 'children' | 'size'> & {
  imageUrl?: string | null;
  // ロゴが無いときの頭文字に使う
  name: string;
  size: CommunityLogoSize;
  // 隣にコミュニティ名が書いてあるなら空のままにする
  alt?: string;
  isLazy?: boolean;
  // 隣の名前やリンクと同じ行き先にするときに渡す。同じリンクが隣にあるので、
  // 読み上げと Tab での移動は隣のリンクに任せ、ここはマウスや指で押すためだけのものにする
  linkTo?: string;
};

function mapSize<T>(size: CommunityLogoSize, fn: (px: number) => T): T | Partial<Record<Breakpoint, T>> {
  if (typeof size === 'number') {
    return fn(size);
  }
  return Object.fromEntries(Object.entries(size).map(([key, px]) => [key, fn(px as number)]));
}

// コミュニティのロゴ枠。サイトのどこでもこれを使い、角丸と余白は大きさから決める。
// ロゴは外周の色で枠を塗り伸ばし、正方形でないロゴでも枠いっぱいに見せる。
// ロゴが無いときも枠は出し、名前の頭文字で見分けられるようにする。
export function CommunityLogo({ linkTo, ...props }: CommunityLogoProps) {
  if (!linkTo) {
    return <CommunityLogoFrame {...props} />;
  }
  return (
    <Box as={'a'}
         href={linkTo}
         tabIndex={-1}
         aria-hidden
         display={'block'}
         flexShrink={0}
         // ロゴが無いときの頭文字に、リンクの下線が引き継がれないようにする
         textDecoration={'none'}
         _hover={{ opacity: 0.8 }}
         >
      <CommunityLogoFrame {...props} />
    </Box>
  );
}

function CommunityLogoFrame({ imageUrl, name, size, alt = '', isLazy, ...rest }: Omit<CommunityLogoProps, 'linkTo'>) {
  const logoBackground = useLogoBackground(imageUrl);
  const boxSize = mapSize(size, (px) => `${px}px`);

  return (
    <Box boxSize={boxSize}
         flexShrink={0}
         bg={imageUrl ? logoBackground : 'bg.muted'}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={mapSize(size, getLogoRadius)}
         p={imageUrl ? mapSize(size, getLogoPadding) : undefined}
         overflow={'hidden'}
         display={'flex'}
         alignItems={'center'}
         justifyContent={'center'}
         {...rest}
         >
      {imageUrl ? (
        <Image src={imageUrl} alt={alt} boxSize={'100%'} fit={'contain'} loading={isLazy ? 'lazy' : undefined} />
      ) : (
        <Text as={'span'}
              aria-hidden={'true'}
              fontFamily={'voiceHeading'}
              fontSize={mapSize(size, getInitialFontSize)}
              fontWeight={'extrabold'}
              lineHeight={'1'}
              color={'fg.muted'}
              >
          {getGroupInitial(name)}
        </Text>
      )}
    </Box>
  );
}
