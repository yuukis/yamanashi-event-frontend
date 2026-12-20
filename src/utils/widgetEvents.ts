import { useEffect, useState } from 'react';
import type { DependencyList } from 'react';
import type { ApiEvent } from '../types/events';
import { useEventsByTiming } from './eventTiming';

export type WidgetEventsState = {
  isLoading: boolean;
  pastEvents: ApiEvent[];
  futureEvents: ApiEvent[];
  errorMessage: string;
};

export function extractErrorMessage(err: unknown): string {
  const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  return detail ?? (err as { message?: string })?.message ?? '';
}

export function useWidgetEvents(fetcher: () => Promise<{ events: ApiEvent[] }>, deps: DependencyList): WidgetEventsState {
  const [data, setData] = useState<{ isLoading: boolean; events: ApiEvent[]; errorMessage: string }>({
    isLoading: true,
    events: [],
    errorMessage: '',
  });
  const { futureEvents, pastEvents } = useEventsByTiming(data.events);
  useEffect(() => {
    let cancelled = false;
    setData((previous) => ({ ...previous, isLoading: true, errorMessage: '' }));
    (async () => {
      try {
        const { events } = await fetcher();
        if (cancelled) {
          return;
        }
        setData({ isLoading: false, events, errorMessage: '' });
      } catch (err) {
        if (cancelled) {
          return;
        }
        setData({ isLoading: false, events: [], errorMessage: extractErrorMessage(err) });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { isLoading: data.isLoading, pastEvents, futureEvents, errorMessage: data.errorMessage };
}
