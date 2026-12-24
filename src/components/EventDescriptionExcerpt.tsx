import { useEffect, useRef, useState } from 'react';
import { Box, Link, SkeletonText, Stack, Text } from '@chakra-ui/react';
import { FiExternalLink } from 'react-icons/fi';
import { fetchEventDescription } from '../utils/api';
import { getEventSourceLabel } from '../utils/eventDetail';
import { htmlToTextBlocks, type TextBlock } from '../utils/htmlText';

// およそ6行ぶん。全部は見せず、続きは主催者のページで読んでもらう。
const EXCERPT_MAX_H = 160;
// 隠れている部分まで読み上げられないよう、描画する量もおさえる
const EXCERPT_MAX_CHARS = 600;

// 全角・半角や空白の違いは、同じ文言とみなす
function normalize(text: string): string {
  return text.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

// 説明文の冒頭がタイトルやキャッチコピーの繰り返しなら省く。すぐ上に出ているので、
// 限られた行数を本文に使う。それしか書かれていないときは、そのまま出す。
function dropRepeatedLead(blocks: TextBlock[], shownTexts: string[]): TextBlock[] {
  const shown = new Set(shownTexts.map(normalize));
  const start = blocks.findIndex(({ text }) => !shown.has(normalize(text)));
  return start > 0 ? blocks.slice(start) : blocks;
}

function takeExcerpt(html: string, shownTexts: string[]): { blocks: TextBlock[]; isCut: boolean } {
  const blocks: TextBlock[] = [];
  let rest = EXCERPT_MAX_CHARS;
  for (const block of dropRepeatedLead(htmlToTextBlocks(html), shownTexts)) {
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
  // すでに受け取っている説明文。undefined のとき(一覧のイベントなど)だけ取得する。
  description?: string | null;
  // パネルの上のほうに、すでに出している文言(タイトルなど)
  shownTexts?: string[];
};

export function EventDescriptionExcerpt({ eventUid, eventUrl, descriptionYear, description, shownTexts = [] }: EventDescriptionExcerptProps) {
  // null: 取得中
  const [fetchedHtml, setFetchedHtml] = useState<string | null>(null);
  const hasDescription = description !== undefined;
  const html = hasDescription ? description ?? '' : fetchedHtml;
  const [isFailed, setIsFailed] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (hasDescription) {
      return;
    }
    let isCancelled = false;
    fetchEventDescription(eventUid, descriptionYear == null ? undefined : { year: descriptionYear })
      .then((fetched) => {
        if (!isCancelled) {
          setFetchedHtml(fetched);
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
  }, [eventUid, descriptionYear, hasDescription]);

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
    // 本文が入ったときに下のものが大きく動かないよう、本文と「続きを読む」の分の高さを空けておく
    return (
      <Box minH={`calc(${EXCERPT_MAX_H}px + 2.75rem)`}>
        <SkeletonText noOfLines={7} spacing={'3'} skeletonHeight={'3'} aria-label={'説明文を読み込んでいます'} />
      </Box>
    );
  }

  const { blocks, isCut } = takeExcerpt(html, shownTexts);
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
        <Stack spacing={'2'} fontSize={'15px'} lineHeight={'1.6'} color={'fg.secondary'}>
          {blocks.map(({ text, isHeading }, index) => (
            // コミュニティの説明文と同じく、見出しは太さだけを変え、ページの見出しの構造には入れない
            <Text key={index}
                  whiteSpace={'pre-line'}
                  overflowWrap={'anywhere'}
                  fontWeight={isHeading ? 'bold' : undefined}
                  color={isHeading ? 'fg.default' : undefined}
                  mb={isHeading ? '-1' : undefined}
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
