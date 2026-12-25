import { Box, Heading, HStack, Link } from '@chakra-ui/react';
import { EventReportSummary } from './EventReportCard';
import { getEventReports, REPORTS_PATH } from '../utils/eventReports';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { FiArrowRight } from 'react-icons/fi';

// トップページから開催レポートの専用ページへの入口。最新の1件だけを見せる。
// 押せるのは中のレポートと「一覧を見る」だけなので、囲みは枠線のない淡い地にする。
export function LatestReportPanel({ layout }: { layout: 'stacked' | 'inline' }) {
  const latestReport = getEventReports()[0];
  if (!latestReport) {
    return null;
  }
  return (
    <Box as={'section'} aria-label={'開催レポート'} bg={'bg.tint'} borderRadius={'xl'} p={'4'}>
      <HStack justify={'space-between'} spacing={'3'} mb={'3'}>
        <Heading as={'h2'} size={'xs'} {...VOICE_HEADING_PROPS} color={'fg.secondary'}>開催レポート</Heading>
        <Link href={REPORTS_PATH}
              fontSize={'sm'}
              fontWeight={'bold'}
              color={'fg.primary'}
              textDecoration={'none'}
              display={'inline-flex'}
              alignItems={'center'}
              gap={'1'}
              aria-label={'開催レポートの一覧を見る'}
              >
          一覧を見る <FiArrowRight aria-hidden />
        </Link>
      </HStack>
      <EventReportSummary report={latestReport} layout={layout} />
    </Box>
  );
}
