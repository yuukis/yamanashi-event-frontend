import { useEffect, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Button,
  CloseButton,
  Heading,
  HStack,
  Link,
  ListItem,
  OrderedList,
  Progress,
  SkeletonText,
  Stack,
  Text,
  UnorderedList,
} from '@chakra-ui/react';
import { LuSparkles } from 'react-icons/lu';
import { getEventSummary, startEventSummary, subscribeEventSummaries, updateEventSummary } from '../utils/eventSummaryStore';
import { getEventDescriptionSummarizerStatus } from '../utils/summarizer';
import { metricLinkProps } from '../utils/metrics';

export const SummaryIcon = LuSparkles;

type EventDescriptionSummaryProps = {
  eventUid: string;
  eventTitle: string;
  eventUrl: string;
  descriptionYear?: number;
  isOpen: boolean;
  onClose: () => void;
};

type MarkdownListItem = {
  text: string;
};

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\))/g;
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const matchIndex = match.index;
    if (matchIndex == null) {
      continue;
    }

    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex));
    }

    if (match[2]) {
      nodes.push(
        <Text as={'strong'} key={`${matchIndex}-strong`} fontWeight={'semibold'}>
          {match[2]}
        </Text>,
      );
    } else if (match[3]) {
      nodes.push(
        <Text as={'code'}
              key={`${matchIndex}-code`}
              px={'1'}
              bg={'bg.muted'}
              borderRadius={'sm'}
              fontSize={'0.9em'}
              >
          {match[3]}
        </Text>,
      );
    } else if (match[4] && match[5]) {
      nodes.push(
        <Link key={`${matchIndex}-link`}
              href={match[5]}
              isExternal
              color={'fg.teal'}
              textDecoration={'underline'}
              >
          {match[4]}
        </Link>,
      );
    }

    lastIndex = matchIndex + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderMarkdownList(items: MarkdownListItem[], ordered: boolean, key: string) {
  const List = ordered ? OrderedList : UnorderedList;

  return (
    <List key={key} spacing={'1'} pl={'4'} m={'0'} fontSize={'sm'}>
      {items.map((item, index) => (
        <ListItem key={index}>
          {renderInlineMarkdown(item.text)}
        </ListItem>
      ))}
    </List>
  );
}

function renderSummaryText(summaryText: string) {
  const blocks: ReactNode[] = [];
  const pendingListItems: MarkdownListItem[] = [];
  let pendingListOrdered = false;
  const lines = summaryText.split(/\r?\n/);

  const flushList = () => {
    if (pendingListItems.length === 0) {
      return;
    }

    blocks.push(renderMarkdownList([...pendingListItems], pendingListOrdered, `list-${blocks.length}`));
    pendingListItems.length = 0;
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }

    const unorderedMatch = line.match(/^[-*]\s+(.+)$/);
    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (unorderedMatch || orderedMatch) {
      const isOrdered = Boolean(orderedMatch);
      if (pendingListItems.length > 0 && pendingListOrdered !== isOrdered) {
        flushList();
      }
      pendingListOrdered = isOrdered;
      pendingListItems.push({ text: (unorderedMatch ?? orderedMatch)![1] });
      return;
    }

    flushList();

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <Heading key={`heading-${index}`}
                 as={'h3'}
                 size={'xs'}
                 mt={blocks.length === 0 ? '0' : '2'}
                 color={'fg.default'}
                 >
          {renderInlineMarkdown(headingMatch[2])}
        </Heading>,
      );
      return;
    }

    const quoteMatch = line.match(/^>\s+(.+)$/);
    if (quoteMatch) {
      blocks.push(
        <Box key={`quote-${index}`}
             borderLeft={'3px solid'}
             borderColor={'border.strong'}
             pl={'2'}
             color={'fg.muted'}
             >
          <Text fontSize={'sm'}>
            {renderInlineMarkdown(quoteMatch[1])}
          </Text>
        </Box>,
      );
      return;
    }

    blocks.push(
      <Text key={`paragraph-${index}`} fontSize={'sm'} whiteSpace={'pre-wrap'}>
        {renderInlineMarkdown(line)}
      </Text>,
    );
  });

  flushList();

  return <Stack spacing={'2'}>{blocks}</Stack>;
}

function SummaryLoading({ downloadProgress }: { downloadProgress: number | null }) {
  if (downloadProgress != null) {
    return (
      <Stack spacing={'2'}>
        <Text fontSize={'sm'} color={'fg.muted'}>AIモデルをダウンロードしています… {downloadProgress}%</Text>
        <Progress value={downloadProgress} size={'xs'} colorScheme={'teal'} borderRadius={'full'} aria-hidden />
      </Stack>
    );
  }
  return (
    <Stack spacing={'2'}>
      <Text fontSize={'sm'} color={'fg.subtle'}>要約しています…</Text>
      <SkeletonText noOfLines={3} spacing={'2'} skeletonHeight={'2'} />
    </Stack>
  );
}

export function EventDescriptionSummary({
  eventUid,
  eventTitle,
  eventUrl,
  descriptionYear,
  isOpen,
  onClose,
}: EventDescriptionSummaryProps) {
  const summary = useSyncExternalStore(subscribeEventSummaries, () => getEventSummary(eventUid));
  const { status: summaryStatus, text: summaryText, error: summaryError, downloadProgress: summaryDownloadProgress } = summary;
  const startSummary = () => startEventSummary(eventUid, eventTitle, descriptionYear);

  // 開かれたときに一度だけ始める。生成済み・生成中の要約は、閉じて開き
  // 直してもそのまま見せる。失敗したときは開き直すとやり直す。
  useEffect(() => {
    if (!isOpen || summaryStatus === 'loading' || summaryStatus === 'done') {
      return;
    }

    let isCancelled = false;
    getEventDescriptionSummarizerStatus().then((status) => {
      if (isCancelled) {
        return;
      }
      if (status === 'needs-download') {
        updateEventSummary(eventUid, { status: 'confirm-download' });
        return;
      }
      void startSummary();
    });

    return () => {
      isCancelled = true;
    };
    // startSummary は描画ごとに作り直されるため依存に含めない。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, eventUid]);

  const handleClose = () => {
    if (summaryStatus === 'confirm-download') {
      updateEventSummary(eventUid, { status: 'idle' });
    }
    onClose();
  };

  if (!isOpen) {
    return null;
  }

  let content: ReactNode;
  if (summaryStatus === 'confirm-download') {
    content = (
      <Stack spacing={'3'}>
        <Text fontSize={'sm'} color={'fg.secondary'}>
          {'要約には、ブラウザに内蔵されたAIモデルのダウンロードが必要です。初回だけ数GB程度の通信が発生します。'}
        </Text>
        <HStack spacing={'2'}>
          <Button size={'sm'} variant={'primary'} onClick={() => void startSummary()}>
            ダウンロードして要約する
          </Button>
          <Button size={'sm'} variant={'ghost'} onClick={handleClose}>
            やめる
          </Button>
        </HStack>
      </Stack>
    );
  } else if (summaryText) {
    content = renderSummaryText(summaryText);
  } else if (summaryStatus === 'error') {
    content = <Text fontSize={'sm'} color={'fg.error'}>{summaryError}</Text>;
  } else {
    content = <SummaryLoading downloadProgress={summaryDownloadProgress} />;
  }

  return (
    <Box as={'section'}
         aria-label={'AIによる要約'}
         p={'3'}
         bg={'bg.subtle'}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={'lg'}
         color={'fg.secondary'}
         lineHeight={'1.7'}
         >
      <HStack justifyContent={'space-between'} mb={'2'}>
        <HStack spacing={'1.5'} color={'fg.muted'}>
          <Box as={SummaryIcon} aria-hidden />
          <Text fontSize={'xs'} fontWeight={'bold'}>AI要約</Text>
        </HStack>
        <CloseButton size={'sm'} aria-label={'要約を閉じる'} onClick={handleClose} />
      </HStack>
      <Box aria-live={'polite'} aria-busy={summaryStatus === 'loading'}>
        {content}
      </Box>
      {summaryStatus !== 'confirm-download' && (
        <Text mt={'3'} fontSize={'xs'} color={'fg.subtle'}>
          {'ブラウザ内蔵のAIによる要約で、誤りを含むことがあります。日時・会場・参加費などは'}
          {eventUrl ? (
            <Link href={eventUrl} isExternal {...metricLinkProps('summary')} color={'fg.teal'} textDecoration={'underline'}>元のページ</Link>
          ) : '元のページ'}
          でご確認ください。
        </Text>
      )}
    </Box>
  );
}
