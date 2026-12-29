import { useEffect } from 'react';
import { Box, Container, Heading, SimpleGrid } from '@chakra-ui/react';
import { SiteHeader, SiteFooter } from '../components/Site';
import { useFixedHeaderBoundary } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { PageIntro } from '../components/PageLayout';
import { EventReportCard } from '../components/EventReportCard';
import { StructuredData } from '../components/StructuredData';
import '../style.css';
import { getEventReports, groupReportsByYear, REPORTS_PATH } from '../utils/eventReports';
import { buildReportsJsonLd } from '../utils/structuredData';
import { CONTENT_MAX_W, MAIN_CONTENT_ID } from '../utils/layout';
import { VOICE_HEADING_PROPS } from '../voiceText';
import { REGION_NAME, SITE_NAME } from '../utils/site';

const REPORTS = getEventReports();
const REPORT_YEARS = groupReportsByYear(REPORTS);
const REPORTS_JSON_LD = buildReportsJsonLd(REPORTS);

function Reports() {
  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();

  useEffect(() => {
    document.title = `開催レポート - ${SITE_NAME}`;
  }, []);

  return (
    <Box bg={'bg.page'} minH={'100vh'} isolation={'isolate'} display={'flex'} flexDirection={'column'}>
      <StructuredData id={'structured-data-reports'} data={REPORTS_JSON_LD} />
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: '開催レポート', href: REPORTS_PATH }]} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        <PageIntro title={'開催レポート'}
                   description={`${REGION_NAME}のITコミュニティが公開した、イベントの開催レポートを紹介しています。記事は掲載元のサイトで開きます。`}
                   />
        <Box ref={headerBoundaryRef} />
        <Box as={'main'} id={MAIN_CONTENT_ID}>
          {REPORT_YEARS.map(({ year, reports }) => (
            <Box key={year} as={'section'} aria-labelledby={`reports-${year}`} mt={{ base: '6', md: '7' }}>
              <Heading as={'h2'} id={`reports-${year}`} size={'md'} {...VOICE_HEADING_PROPS} color={'fg.default'} mb={'3'}>{year}年</Heading>
              <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={{ base: '2.5', md: '4' }}>
                {reports.map((report) => <EventReportCard key={report.url} report={report} />)}
              </SimpleGrid>
            </Box>
          ))}
        </Box>
      </Container>
      <SiteFooter />
    </Box>
  );
}

export default Reports;
