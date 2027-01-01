import { Box, Image, type BoxProps } from '@chakra-ui/react';
import { metricLinkProps } from '../utils/metrics';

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

// 詳細パネルとイベントのページの画像の枠。元ページがあれば、押すとそこを新しいタブで開く。
// 同じ行き先の申し込みボタンがあるので、読み上げと Tab での移動はそちらに任せる
export function EventImageFrame({ href, children, ...rest }: BoxProps & { href?: string | null }) {
  const linkProps = href
    ? { as: 'a' as const, href, ...metricLinkProps('image'), target: '_blank', rel: 'noopener noreferrer', tabIndex: -1, 'aria-hidden': true, display: 'block', _hover: { opacity: 0.9 } }
    : {};
  return (
    <Box position={'relative'} overflow={'hidden'} bg={'bg.muted'} {...linkProps} {...rest}>
      {children}
    </Box>
  );
}
