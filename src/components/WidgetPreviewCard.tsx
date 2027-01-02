import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Box, Card, CardBody, Heading, Stack, Text } from '@chakra-ui/react';
import { CopySnippetBlock } from './CopySnippetBlock';
import { useWidgetIframeAutoHeight, WIDGET_RESIZE_MESSAGE_TYPE } from '../utils/widgetResize';
import { SITE_URL as SITE_ORIGIN } from '../utils/site';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { withWidgetPreviewMark } from '../utils/metrics';

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeJsSingleQuotedString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, '\\\'');
}

function buildSnippet(embedPath: string, iframeTitle: string, elementId: string, fixedHeight?: string): string {
  const src = escapeHtmlAttribute(`${SITE_ORIGIN}${embedPath}`);
  const idAttr = escapeHtmlAttribute(elementId);
  const title = escapeHtmlAttribute(iframeTitle);

  if (fixedHeight) {
    const height = escapeHtmlAttribute(fixedHeight);
    return [
      `<iframe id="${idAttr}"`,
      `        src="${src}"`,
      `        style="width:100%;height:${height};border:0;"`,
      `        scrolling="no"`,
      `        title="${title}"></iframe>`,
    ].join('\n');
  }

  const idJs = escapeJsSingleQuotedString(elementId);
  return [
    `<iframe id="${idAttr}"`,
    `        src="${src}"`,
    `        style="width:100%;border:0;"`,
    `        scrolling="no"`,
    `        title="${title}"></iframe>`,
    `<script>`,
    `  (function () {`,
    `    var iframe = document.getElementById('${idJs}');`,
    `    if (!iframe) return;`,
    `    window.addEventListener('message', function (event) {`,
    `      if (event.source !== iframe.contentWindow) return;`,
    `      if (!event.data || event.data.type !== '${WIDGET_RESIZE_MESSAGE_TYPE}') return;`,
    `      var height = event.data.height;`,
    `      if (typeof height !== 'number' || !isFinite(height) || height < 0) return;`,
    `      iframe.style.height = height + 'px';`,
    `    });`,
    `  })();`,
    `</script>`,
  ].join('\n');
}

// 横並び表示(md以上)にしたときのプレビュー枠の固定幅。ブログの
// サイドバーに置くウィジェットとして想定している幅に合わせる。
const SIDE_BY_SIDE_PREVIEW_WIDTH = '360px';

type WidgetPreviewCardProps = {
  title: string;
  description: string;
  previewPath: string;
  embedPath: string;
  iframeTitle: string;
  elementId: string;
  controls?: ReactNode;
  // side-by-sideはプレビューがカード幅いっぱいに間延びするのを防ぐ
  layout?: 'stacked' | 'side-by-side';
  fixedHeight?: string;
  showTitle?: boolean;
  variant?: 'card' | 'plain';
};

export function WidgetPreviewCard({
  title,
  description,
  previewPath,
  embedPath,
  iframeTitle,
  elementId,
  controls,
  layout = 'stacked',
  fixedHeight,
  showTitle = true,
  variant = 'card',
}: WidgetPreviewCardProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  useWidgetIframeAutoHeight(iframeRef);

  const isSideBySide = layout === 'side-by-side';

  const content = (
    <Stack spacing={'3'}>
      {showTitle && (
        <Heading size={'sm'} {...VOICE_HEADING_PROPS} color={'fg.secondary'}>{ title }</Heading>
      )}
      <Text fontSize={'sm'} color={'fg.muted'} lineHeight={'1.8'}>{ description }</Text>
      { controls }
      <Stack direction={isSideBySide ? {base: 'column', md: 'row'} : 'column'}
             spacing={isSideBySide ? '4' : '3'}
             align={'flex-start'}
             >
        {/* ブログパーツはいつもライト表示なので、明るい台紙にのせて「埋め込んだときの姿」として見せる
            (ダークで白い一覧が幅いっぱいの板にならないようにする) */}
        <Box bg={'bg.widgetStage'}
             p={'3'}
             borderRadius={'lg'}
             w={isSideBySide ? {base: '100%', md: SIDE_BY_SIDE_PREVIEW_WIDTH} : '100%'}
             flexShrink={0}
             >
          <Box bg={'white'} borderRadius={'md'} overflow={'hidden'} shadow={'xs'}>
            <iframe ref={iframeRef}
                    src={withWidgetPreviewMark(previewPath)}
                    title={iframeTitle}
                    loading={'lazy'}
                    style={{ width: '100%', height: fixedHeight, border: 0, display: 'block' }}
                    />
          </Box>
        </Box>
        <Box w={'100%'} minW={'0'} flex={isSideBySide ? '1' : undefined}>
          <CopySnippetBlock code={buildSnippet(embedPath, iframeTitle, elementId, fixedHeight)}
                            label={`${title}の埋め込みスニペット`}
                            />
        </Box>
      </Stack>
    </Stack>
  );

  if (variant === 'plain') {
    return content;
  }

  return (
    <Card variant={'outline'} borderRadius={'md'}>
      <CardBody>
        { content }
      </CardBody>
    </Card>
  );
}
