import { useState } from 'react';
import { Box, Image, Text, useToast } from '@chakra-ui/react';
import { copyEventLink } from '../utils/copyEventLink';

type ShareCardPreviewProps = {
  // 共有したときに出る画像(OGP)
  imageUrl: string;
  // 押したときにコピーするページの URL
  pageUrl: string;
};

// このページを共有したときに出るカードの見本。運営者が自分のページを見たときに、
// 共有するとどう見えるかが分かるようにする。押して何も起きない画像は作らないので、
// 押すと隣の「リンクをコピー」と同じくページのリンクをコピーする。押せるので枠線と白い地にする。
// 画像が読み込めなければ、見本ごと出さない。
// 大きさは、PC の右の列(18.75rem から欄の余白を除いた幅)に収まる大きさまでにする。
// 992px 未満では欄が本文の幅に広がるが、見本は「こう見える」が分かればよく、大きいと目立ちすぎる
const MAX_WIDTH = '16.25rem';

export function ShareCardPreview({ imageUrl, pageUrl }: ShareCardPreviewProps) {
  const toast = useToast();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (failedUrl === imageUrl) {
    return null;
  }
  return (
    <Box mt={'3'} data-testid={'share-card-preview'}>
      <Text fontSize={'xs'} color={'fg.muted'} mb={'1.5'}>共有したときの表示</Text>
      <Box as={'button'}
           type={'button'}
           display={'block'}
           w={'100%'}
           maxW={MAX_WIDTH}
           p={'0'}
           bg={'bg.surface'}
           border={'1px solid'}
           borderColor={'border.default'}
           borderRadius={'lg'}
           overflow={'hidden'}
           cursor={'pointer'}
           transition={'border-color 150ms ease-out'}
           _hover={{ borderColor: 'border.emphasized' }}
           _focusVisible={{ boxShadow: 'outline', outline: 'none' }}
           aria-label={'このページのリンクをコピー'}
           title={'押すとリンクをコピー'}
           onClick={() => copyEventLink(pageUrl, toast)}
           >
        <Image src={imageUrl}
               alt={''}
               display={'block'}
               w={'100%'}
               h={'auto'}
               htmlWidth={1200}
               htmlHeight={630}
               loading={'lazy'}
               onError={() => setFailedUrl(imageUrl)}
               />
      </Box>
    </Box>
  );
}
