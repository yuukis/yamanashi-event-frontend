import { useRef } from 'react';
import { Box, Heading, Stack, Text, Link } from '@chakra-ui/react';
import {
  WidgetEventItem,
  WidgetEventSkeleton,
  WidgetEventEmpty,
  WidgetEventError,
} from './WidgetEventItem';
import { useReportWidgetHeight } from '../utils/widgetResize';
import type { ApiEvent } from '../types/events';
import { SITE_NAME, SITE_URL } from '../utils/site';

type WidgetEventsPanelProps = {
  isLoading: boolean;
  futureEvents: ApiEvent[];
  pastEvents: ApiEvent[];
  errorMessage: string;
  limit: number;
  heading?: string;
};

export function WidgetEventsPanel({ isLoading, futureEvents, pastEvents, errorMessage, limit, heading }: WidgetEventsPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  useReportWidgetHeight(containerRef);

  const renderList = (events: ApiEvent[]) => {
    if (isLoading) {
      return <WidgetEventSkeleton />;
    }
    if (errorMessage) {
      return <WidgetEventError message={errorMessage} />;
    }
    if (events.length === 0) {
      return <WidgetEventEmpty />;
    }
    return events.slice(0, limit).map((event) => <WidgetEventItem key={event.uid} event={event} />);
  };

  return (
    <Box ref={containerRef} bg={'bg.surface'} p={'4'} borderRadius={'md'} boxShadow={'inset 0 0 0 1px #e2e8f0'}>
      {heading && (
        <Heading size={'md'} mb={'4'}>{ heading }</Heading>
      )}

      <Heading size={'sm'} mb={'2'} color={'fg.muted'}>直近開催イベント</Heading>
      <Stack spacing={'1'} mb={'6'} divider={<Box borderBottomWidth={'1px'} borderColor={'border.subtle'} />}>
        { renderList(futureEvents) }
      </Stack>

      <Heading size={'sm'} mb={'2'} color={'fg.muted'}>終了したイベント</Heading>
      <Stack spacing={'1'} mb={'4'} divider={<Box borderBottomWidth={'1px'} borderColor={'border.subtle'} />}>
        { renderList(pastEvents) }
      </Stack>

      <Text fontSize={'xs'} color={'fg.faint'} textAlign={'right'}>
        Powered by{' '}
        <Link href={SITE_URL} isExternal color={'primary.700'}>
          {SITE_NAME}
        </Link>
      </Text>
    </Box>
  );
}
