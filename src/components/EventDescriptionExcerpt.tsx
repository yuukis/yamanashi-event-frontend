import { useEffect, useRef, useState } from 'react';
import { Box, Link, SkeletonText, Stack, Text } from '@chakra-ui/react';
import { FiExternalLink } from 'react-icons/fi';
import { fetchEventDescription } from '../utils/api';
import { getEventSourceLabel } from '../utils/eventDetail';
import { htmlToTextBlocks, type TextBlock } from '../utils/htmlText';

// およそ6行ぶん。全部は見せず、続きは主催者のページで読んでもらう。
const EXCERPT_MAX_H = 176;
// 隠れている部分まで読み上げられないよう、描画する量もおさえる
const EXCERPT_MAX_CHARS = 600;

function takeExcerpt(html: string): { blocks: TextBlock[]; isCut: boolean } {
  const blocks: TextBlock[] = [];
  let rest = EXCERPT_MAX_CHARS;
  for (const block of htmlToTextBlocks(html)) {
    if (rest <= 0) {
      return { blocks, isCut: true };
    }
    blocks.push({ ...block, text: block.text.slice(0, rest) });
    if (block.text.length > rest) {
      return { blocks, isCut: true };
    }
    rest -= block.text.length;
  }
  return { blocks, isCut: false };
}

type EventDescriptionExcerptProps = {
  eventUid: string;
  eventUrl: string;
  descriptionYear?: number;
};

export function EventDescriptionExcerpt({ eventUid, eventUrl, descriptionYear }: EventDescriptionExcerptProps) {
  // null: 取得中
  const [html, setHtml] = useState<string | null>(null);
  const [isFailed, setIsFailed] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isCancelled = false;
    fetchEventDescription(eventUid, descriptionYear == null ? undefined : { year: descriptionYear })
      .then((description) => {
        if (!isCancelled) {
          setHtml(description);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setIsFailed(true);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [eventUid, descriptionYear]);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) {
      return;
    }
    const check = () => setIsOverflowing(el.scrollHeight > EXCERPT_MAX_H + 1);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [html]);

  if (isFailed) {
    return <Text fontSize={'sm'} color={'fg.muted'}>説明文を読み込めませんでした。</Text>;
  }
  if (html === null) {
    return <SkeletonText noOfLines={5} spacing={'3'} skeletonHeight={'3'} aria-label={'説明文を読み込んでいます'} />;
  }

  const { blocks, isCut } = takeExcerpt(html);
  if (blocks.length === 0) {
    return <Text fontSize={'sm'} color={'fg.muted'}>説明文はありません。</Text>;
  }
  const hasMore = isCut || isOverflowing;

  return (
    <Box>
      <Box ref={bodyRef}
           data-testid={'event-description-excerpt'}
           maxH={`${EXCERPT_MAX_H}px`}
           overflow={'hidden'}
           sx={hasMore ? { maskImage: 'linear-gradient(to bottom, black calc(100% - 3.5rem), transparent)' } : undefined}
           >
        <Stack spacing={'2.5'} fontSize={'15px'} lineHeight={'1.75'} color={'fg.secondary'}>
          {blocks.map(({ text, isHeading }, index) => (
            // コミュニティの説明文と同じく、見出しは太さだけを変え、ページの見出しの構造には入れない
            <Text key={index}
                  whiteSpace={'pre-line'}
                  overflowWrap={'anywhere'}
                  fontWeight={isHeading ? 'bold' : undefined}
                  color={isHeading ? 'fg.default' : undefined}
                  mb={isHeading ? '-1.5' : undefined}
                  >
              {text}
            </Text>
          ))}
        </Stack>
      </Box>
      {hasMore && eventUrl && (
        <Link href={eventUrl}
              isExternal
              display={'inline-flex'}
              alignItems={'center'}
              gap={'1.5'}
              minH={'2.75rem'}
              fontSize={'15px'}
              fontWeight={'medium'}
              color={'fg.primary'}
              textDecoration={'none'}
              _hover={{ textDecoration: 'underline' }}
              >
          続きを{getEventSourceLabel(eventUrl)}で読む
          <Box as={FiExternalLink} aria-hidden />
        </Link>
      )}
    </Box>
  );
}
