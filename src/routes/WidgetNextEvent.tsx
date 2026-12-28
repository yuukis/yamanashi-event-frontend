import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { NextEventBanner } from '../components/NextEventBanner';
import { WidgetEventError } from '../components/WidgetEventItem';
import { fetchGroup, fetchGroupEvents } from '../utils/api';
import { extractErrorMessage } from '../utils/widgetEvents';
import { useEventsByTiming } from '../utils/eventTiming';
import { WIDGET_NEXT_EVENT_FIELDS, WIDGET_GROUP_FIELDS } from '../utils/widgetFields';
import type { ApiEvent, ApiGroupDetail } from '../types/events';
import { SITE_NAME } from '../utils/site';

const NO_EVENTS: ApiEvent[] = [];

function WidgetNextEvent() {
  const { groupKey } = useParams<{ groupKey: string }>();
  // 取得が終わるまでは null
  const [events, setEvents] = useState<ApiEvent[] | null>(null);
  const [group, setGroup] = useState<ApiGroupDetail | null>(null);
  const [isGroupUnavailable, setIsGroupUnavailable] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const { futureEvents } = useEventsByTiming(events ?? NO_EVENTS);
  const nextEvent = futureEvents[0] ?? null;
  // コミュニティの情報は、次回の予定がないときの表示にだけ使う。
  // 表示中に最後の予定が終わった場合も、その時点で取得する。
  const needsGroup = events !== null && !nextEvent && !group && !isGroupUnavailable;

  useEffect(() => {
    setEvents(null);
    setGroup(null);
    setIsGroupUnavailable(false);
    setErrorMessage('');
    if (!groupKey) {
      return;
    }
    let cancelled = false;
    fetchGroupEvents(groupKey, { fields: WIDGET_NEXT_EVENT_FIELDS })
      .then((eventsPage) => {
        if (!cancelled) {
          setEvents(eventsPage.events);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMessage(extractErrorMessage(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [groupKey]);

  useEffect(() => {
    if (!groupKey || !needsGroup) {
      return;
    }
    let cancelled = false;
    fetchGroup(groupKey, WIDGET_GROUP_FIELDS)
      .then((fetchedGroup) => {
        if (!cancelled) {
          setGroup(fetchedGroup);
        }
      })
      .catch(() => {
        // イベントは取得できているので、エラーにせずロゴなしで予定なしを表示する
        if (!cancelled) {
          setIsGroupUnavailable(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [groupKey, needsGroup]);

  document.title = `${SITE_NAME} - 次回イベント予定ウィジェット`;

  if (!groupKey) {
    return <WidgetEventError message={'コミュニティが指定されていません'} />;
  }

  return (
    <NextEventBanner isLoading={!errorMessage && (events === null || needsGroup)}
                     group={group}
                     nextEvent={nextEvent}
                     errorMessage={errorMessage}
                     />
  );
}

export default WidgetNextEvent;
