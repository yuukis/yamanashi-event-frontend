import { useState } from 'react';
import { AspectRatio, Box, Flex, Heading, HStack, Image, LinkBox, LinkOverlay, Text, type AspectRatioProps } from '@chakra-ui/react';
import { FiExternalLink } from 'react-icons/fi';
import { formatReportDate, formatReportSource } from '../utils/eventReports';
import type { EventReport } from '../data/eventReports';

// 画像は掲載元から直接読み込む。記事の差し替えや削除で読めなくなったら、
// 枠ごと消して文字だけのカードにする。
function ReportImage({ src, ...rest }: { src?: string } & AspectRatioProps) {
  const [isFailed, setIsFailed] = useState(false);
  if (!src || isFailed) {
    return null;
  }
  return (
    <AspectRatio ratio={1.91} bg={'bg.muted'} overflow={'hidden'} flexShrink={0} pointerEvents={'none'} {...rest}>
      <Image src={src} alt={''} loading={'lazy'} objectFit={'cover'} onError={() => setIsFailed(true)} />
    </AspectRatio>
  );
}

// 専用ページのカード。スマホでは画像を左に小さく置き、md 以上では上に大きく置く。
export function EventReportCard({ report }: { report: EventReport }) {
  return (
    <LinkBox as={'article'}
             role={'group'}
             display={'flex'}
             flexDirection={{ base: 'row', md: 'column' }}
             gap={{ base: '3', md: '0' }}
             p={{ base: '3', md: '0' }}
             bg={'bg.surface'}
             border={'1px solid'}
             borderColor={'border.default'}
             borderRadius={'xl'}
             boxShadow={'xs'}
             overflow={'hidden'}
             transition={'box-shadow 150ms ease-out, border-color 150ms ease-out'}
             _hover={{ md: { boxShadow: 'md', borderColor: 'border.strong' } }}
             >
      <ReportImage src={report.imageUrl}
                   w={{ base: '7rem', md: '100%' }}
                   alignSelf={'flex-start'}
                   borderRadius={{ base: 'md', md: 'none' }}
                   />
      <Flex direction={'column'} flex={'1'} minW={0} gap={{ base: '1', md: '2' }} p={{ base: '0', md: '4' }}>
        <Heading as={'h3'}
                 fontSize={{ base: 'sm', md: 'md' }}
                 lineHeight={'1.45'}
                 color={'fg.default'}
                 _groupHover={{ color: 'fg.primary' }}
                 >
          <LinkOverlay href={report.url} isExternal textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
            {report.title}
          </LinkOverlay>
        </Heading>
        <Box mt={{ md: 'auto' }}>
          <Text fontSize={{ base: 'xs', md: 'sm' }} color={'fg.secondary'}>{report.community}</Text>
          <HStack justify={'space-between'} spacing={'2'} fontSize={'xs'} color={'fg.muted'}>
            <Text minW={0}>
              <time dateTime={report.publishedAt}>{formatReportDate(report.publishedAt)}</time>
              {` · ${formatReportSource(report)}`}
            </Text>
            <Box as={FiExternalLink} display={{ base: 'none', md: 'block' }} flexShrink={0} aria-hidden />
          </HStack>
        </Box>
      </Flex>
    </LinkBox>
  );
}

// トップページのパネルの中身。サイドバーでは縦に、スマホ・タブレットでは
// 高さを抑えるため画像を左に小さく置く。コミュニティのページでは、どれも同じ名前に
// なるコミュニティ名を出さず(showCommunity)、狭い右の列に合わせて画像を小さくする(imageW)。
export function EventReportSummary({ report, layout, showCommunity = true, imageW = '7.5rem' }: {
  report: EventReport;
  layout: 'stacked' | 'inline';
  showCommunity?: boolean;
  imageW?: string;
}) {
  const isInline = layout === 'inline';
  return (
    <LinkBox role={'group'}
             display={'flex'}
             flexDirection={isInline ? 'row' : 'column'}
             alignItems={isInline ? 'center' : 'stretch'}
             gap={isInline ? '3' : '2'}
             >
      <ReportImage src={report.imageUrl} w={isInline ? imageW : '100%'} borderRadius={'md'} />
      <Box flex={'1'} minW={0}>
        <Text fontSize={'sm'} fontWeight={'bold'} lineHeight={'1.45'} color={'fg.default'} _groupHover={{ color: 'fg.primary' }}>
          <LinkOverlay href={report.url} isExternal textDecoration={'none'} _hover={{ textDecoration: 'none' }}>
            {report.title}
          </LinkOverlay>
        </Text>
        <Text fontSize={'xs'} color={'fg.muted'} mt={'1'}>
          {showCommunity && `${report.community} · `}
          <time dateTime={report.publishedAt}>{formatReportDate(report.publishedAt, { withYear: true })}</time>
        </Text>
      </Box>
    </LinkBox>
  );
}
