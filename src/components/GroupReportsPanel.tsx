import { useState } from 'react';
import { Box, Button, Stack } from '@chakra-ui/react';
import { EventReportSummary } from './EventReportCard';
import { ReportsPanelHeader } from './ReportsPanelHeader';
import type { EventReport } from '../data/eventReports';

const VISIBLE_REPORT_COUNT = 3;

// コミュニティのページに出す、そのコミュニティの開催レポート。本文の列はイベントの予定と記録だけに
// したいので、右の列(スマホでは過去のイベントの後)に小さく並べる。このコミュニティの続きは、その場に出す
// (見出しの横の「一覧を見る」の行き先 /reports は、全コミュニティが混ざる)。
export function GroupReportsPanel({ reports }: { reports: readonly EventReport[] }) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (reports.length === 0) {
    return null;
  }
  const visibleReports = isExpanded ? reports : reports.slice(0, VISIBLE_REPORT_COUNT);
  return (
    <Box as={'section'} aria-label={'開催レポート'} bg={'bg.tint'} borderRadius={'xl'} p={{ base: '4', md: '5' }}>
      <ReportsPanelHeader />
      <Stack spacing={'3.5'}>
        {visibleReports.map((report) => (
          <EventReportSummary key={report.url} report={report} layout={'inline'} showCommunity={false} imageW={'6rem'} />
        ))}
      </Stack>
      {visibleReports.length < reports.length && (
        <Button size={'sm'}
                variant={'more'}
                w={'full'}
                mt={'4'}
                aria-label={'開催レポートをもっと見る'}
                onClick={() => setIsExpanded(true)}
                >
          もっと見る
        </Button>
      )}
    </Box>
  );
}
