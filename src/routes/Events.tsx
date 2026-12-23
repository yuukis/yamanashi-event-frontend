import { useEffect, useState } from 'react';
import { SiteHeader, SiteFooter, FooterLastModified } from '../components/Site';
import { useFixedHeaderBoundary } from '../utils/headerHooks';
import { PageBreadcrumb } from '../components/PageBreadcrumb';
import { YearSummaryCard, YearSummaryCardSkeleton } from '../components/YearSummaryCard';
import { ErrorEventBody } from '../components/ErrorEventBody';
import { StructuredData } from '../components/StructuredData';
import { PageIntro } from '../components/PageLayout';
import '../style.css';
import { Container, Box, Stack, Text } from '@chakra-ui/react';
import { fetchEventsSummary } from '../utils/api';
import { sortYearsAscending, buildHeatmapGrid, getMaxHeatmapCount } from '../utils/eventsSummary';
import { buildYearArchiveJsonLd } from '../utils/structuredData';
import { CONTENT_MAX_W } from '../utils/layout';
import type { ApiEventsSummary, ApiHeatmapBucket } from '../types/events';

const SKELETON_ROW_COUNT = 8;
const SLOW_LOADING_HINT_DELAY_MS = 5000;

type EventsState = {
  isLoading: boolean;
  summary: ApiEventsSummary | null;
  lastModified: string | null;
  errorMessage: string;
};

function Events() {
  const [data, setData] = useState<EventsState>({
    isLoading: true,
    summary: null,
    lastModified: null,
    errorMessage: '',
  });
  const [isSlowLoading, setIsSlowLoading] = useState(false);

  const headerBoundaryRef = useFixedHeaderBoundary<HTMLDivElement>();

  document.title = `イベントアーカイブ - Yamanashi Developer Hub`;

  useEffect(() => {
    let cancelled = false;
    setIsSlowLoading(false);

    const slowLoadingTimer = window.setTimeout(() => {
      if (!cancelled) {
        setIsSlowLoading(true);
      }
    }, SLOW_LOADING_HINT_DELAY_MS);

    fetchEventsSummary()
      .then(({ summary, lastModified }) => {
        if (!cancelled) {
          setData({ isLoading: false, summary, lastModified, errorMessage: '' });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const errorMessage = err instanceof Error ? err.message : String(err);
          setData({ isLoading: false, summary: null, lastModified: null, errorMessage });
        }
      })
      .finally(() => {
        window.clearTimeout(slowLoadingTimer);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(slowLoadingTimer);
    };
  }, []);

  const years = data.summary ? sortYearsAscending(data.summary.years) : [];
  const heatmap = data.summary?.heatmap ?? [];
  const maxMonthCount = getMaxHeatmapCount(heatmap);
  const monthsByYear = new Map(buildHeatmapGrid(heatmap).map((row) => [row.year, row.months]));
  const emptyMonths: ApiHeatmapBucket[] = [];

  const structuredData = years.length > 0
    ? buildYearArchiveJsonLd(years.map((year) => year.year))
    : null;

  return (
    <Box bg={'bg.page'} w={'100vw'} minH={'100vh'} isolation={'isolate'}>
      <StructuredData id={'structured-data-events'} data={structuredData} />
      <SiteHeader contentMaxW={CONTENT_MAX_W} />
      <PageBreadcrumb maxW={CONTENT_MAX_W} items={[{ label: 'イベントアーカイブ', href: '/events' }]} />
      <Container maxW={CONTENT_MAX_W} px={'4'} pt={{ base: '3', md: '4' }}>
        <PageIntro title={'イベントアーカイブ'}
                   description={'山梨県内で開かれたITイベントの記録を年ごとにまとめています。年の横のグラフは月ごとの開催数、並んでいるのはその年にイベントの記録があるコミュニティです。'}
                   />
      </Container>
      <Container maxW={CONTENT_MAX_W} p={{ base: '0', md: '4' }} pt={{ base: '4', md: '4' }}>
        <Box ref={headerBoundaryRef} />
        <Stack as={'main'} spacing={'8'}>
          {data.errorMessage ? (
            <Box ml={{base: '4', md: '0'}} mr={{base: '4', md: '0'}}>
              <ErrorEventBody message={data.errorMessage} />
            </Box>
          ) : (
            <Stack spacing={'3'}>
              {data.isLoading && isSlowLoading && (
                <Text fontSize={'xs'}
                      color={'fg.subtle'}
                      textAlign={'center'}
                      ml={{base: '4', md: '0'}}
                      mr={{base: '4', md: '0'}}
                      >
                  読み込みに時間がかかっています。もうしばらくお待ちください。
                </Text>
              )}
              <Stack spacing={'3'}
                     ml={{base: '4', md: '0'}}
                     mr={{base: '4', md: '0'}}
                     >
                {data.isLoading
                  ? Array.from({length: SKELETON_ROW_COUNT}).map((_, i) => (
                      <YearSummaryCardSkeleton key={i} />
                    ))
                  : years.map((year) => (
                      <YearSummaryCard key={year.year}
                                        summary={year}
                                        months={monthsByYear.get(year.year) ?? emptyMonths}
                                        maxMonthCount={maxMonthCount}
                                        />
                    ))
                }
              </Stack>
              {data.lastModified &&
                <FooterLastModified lastModified={data.lastModified} />
              }
            </Stack>
          )}
        </Stack>
        <SiteFooter />
      </Container>
    </Box>
  );
}

export default Events;
