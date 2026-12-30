import { Box } from '@chakra-ui/react';
import { EventReportSummary } from './EventReportCard';
import { ReportsPanelHeader } from './ReportsPanelHeader';
import { getEventReports } from '../utils/eventReports';

// トップページから開催レポートの専用ページへの入口。最新の1件だけを見せる。
// 押せるのは中のレポートと「一覧を見る」だけなので、囲みは枠線のない淡い地にする。
export function LatestReportPanel({ layout }: { layout: 'stacked' | 'inline' }) {
  const latestReport = getEventReports()[0];
  if (!latestReport) {
    return null;
  }
  return (
    <Box as={'section'} aria-label={'開催レポート'} bg={'bg.tint'} borderRadius={'xl'} p={'4'}>
      <ReportsPanelHeader />
      <EventReportSummary report={latestReport} layout={layout} />
    </Box>
  );
}
