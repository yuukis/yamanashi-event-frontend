import { useEffect, useRef, useState } from 'react';
import { Box, Link, Text } from '@chakra-ui/react';
import { FiExternalLink } from 'react-icons/fi';
import { takeDescriptionExcerpt } from '../utils/descriptionExcerpt';
import { getEventSourceLabel } from '../utils/eventDetail';
import { subscribeTextLayoutChange } from '../utils/textLayoutChange';

const EXCERPT_LINES = 4;
// 4行ぶんより十分多い文字数。隠れている部分まで読み上げられないよう、描画する量をおさえる
const EXCERPT_MAX_CHARS = 300;

type GroupDescriptionExcerptProps = {
  description: string;
  // 続きを読んでもらう主催者のページ。無ければ「続きを…」は出さない
  sourceUrl: string;
  // すぐ近くに出している文言(コミュニティ名・サブタイトル)。説明文の冒頭が同じなら省く
  shownTexts: string[];
};

// コミュニティの説明文の頭だけを、見出しも本文も同じ大きさの一続きの文として4行まで見せる。
// 全文はこのサイトでは出さず、収まりきらないときは主催者のページへ送る。
export function GroupDescriptionExcerpt({ description, sourceUrl, shownTexts }: GroupDescriptionExcerptProps) {
  const [isOverflowing, setIsOverflowing] = useState(false);
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const { blocks, isCut } = takeDescriptionExcerpt(description, shownTexts, EXCERPT_MAX_CHARS);
  const joined = blocks.map((block) => block.text.replace(/\n/g, ' ')).join(' ');
  // 文字数で切ったときは、4行に収まっても途中で終わっていると分かるようにする
  const text = isCut && joined ? `${joined.trimEnd()}…` : joined;

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) {
      return;
    }
    const check = () => setIsOverflowing(el.scrollHeight > el.clientHeight + 1);
    check();
    return subscribeTextLayoutChange(check);
  }, [text]);

  if (!text) {
    return null;
  }
  const hasMore = isCut || isOverflowing;

  return (
    <Box>
      <Text ref={bodyRef}
            data-testid={'group-description'}
            noOfLines={EXCERPT_LINES}
            fontSize={'sm'}
            lineHeight={'1.8'}
            color={'fg.secondary'}
            overflowWrap={'anywhere'}
            >
        {text}
      </Text>
      {hasMore && sourceUrl && (
        <Link href={sourceUrl}
              isExternal
              display={'inline-flex'}
              alignItems={'center'}
              gap={'1'}
              minH={{base: '2.75rem', lg: '2rem'}}
              fontSize={'sm'}
              color={'fg.primarySoft'}
              textDecoration={'underline'}
              textUnderlineOffset={'3px'}
              >
          続きを{getEventSourceLabel(sourceUrl)}で読む
          <Box as={FiExternalLink} aria-hidden />
        </Link>
      )}
    </Box>
  );
}
