import { Box, Image } from '@chakra-ui/react';

// 画像は切り抜かずに全体を見せ、余白は同じ画像をぼかして埋める。
// 大きさは親(position: relative・overflow: hidden)で決める。
export function EventImage({ src, onError, isLazy = false }: { src: string; onError: () => void; isLazy?: boolean }) {
  return (
    <>
      <Box position={'absolute'}
           inset={'-4'}
           bgImage={`url(${JSON.stringify(src)})`}
           bgSize={'cover'}
           bgPosition={'center'}
           filter={'blur(16px)'}
           opacity={0.5}
           aria-hidden
           />
      <Image src={src}
             alt={''}
             loading={isLazy ? 'lazy' : undefined}
             position={'relative'}
             w={'100%'}
             h={'100%'}
             fit={'contain'}
             onError={onError}
             />
    </>
  );
}
