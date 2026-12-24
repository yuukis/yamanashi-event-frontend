import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import { HStack, Text, Button, useMediaQuery, useDisclosure, useToast } from '@chakra-ui/react';
import { formatEventDateKey } from '../utils/eventAnchors';
import { getEventArea, getEventLocality, getOutsidePrefecture } from '../utils/eventAreas';
import { copyEventLink } from '../utils/copyEventLink';
import { closeEventDetail, isEventDetailOpenOn, openEventDetail, registerEventCard, subscribeEventDetail, syncEventDetailHistory } from '../utils/eventDetailStore';
import { EVENT_CARD_HIGHLIGHT_EVENT, EVENT_CARD_OPEN_EVENT } from '../utils/hashScroll';
import { NATIVE_SHARE_LABEL } from './ShareButtons';
import { buildEventShareUrl, isNativeShareSupported, shareEventViaNativeShare } from '../utils/share';
import { subscribeNow, getNow } from '../utils/nowTicker';
import { isEventNew } from '../utils/newEventTracking';
import { subscribeTrackingData, getTrackingDataSnapshot } from '../utils/newEventTrackingStore';
import { isEventMarked, markEvent, unmarkEvent } from '../utils/markedEvents';
import { isArchiveEvent, isVisibleEvent } from '../utils/eventGroups';
import { subscribeMarkedEvents, getMarkedEventsSnapshot, updateMarkedEventsData } from '../utils/markedEventsStore';
import { buildEventXSearchUrl, getEventXSearchLabel } from '../utils/eventXSearch';
import type { EventWithGroup } from '../types/events';
import { getRecapReturnYear } from '../utils/recapReturn';

const DAY_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

export type EventBodyProps = {
  event: EventWithGroup;
  anchorId?: string;
  selectedKeyword?: string | null;
  onKeywordClick?: (keyword: string) => void;
  enableSummarizer?: boolean;
  summaryDescriptionYear?: number;
};

function getPlace(event: EventWithGroup) {
  const isOnline = getEventArea(event) === 'online';
  // 県外で会場名がないときは住所をそのまま出す。住所に都道府県名が入っている
  // ので、前に添えると「東京都 · 東京都…」と重なってしまう。
  const isAddressOnlyOutside = !event.place && getOutsidePrefecture(event) !== null;
  const locality = isAddressOnlyOutside ? null : getEventLocality(event);
  const placeText = isOnline
    ? (event.place || 'オンライン')
    : [locality, event.place || event.address].filter(Boolean).join(' · ');
  // 詳細パネルは住所も並べる。地名は住所から取り出したものなので、会場名の前に添えると必ず重なる。
  const venueText = isOnline ? placeText : (event.place || event.address || '');
  const venueAddress = event.address && !venueText.includes(event.address) ? event.address : null;
  return { isOnline, placeText, venueText, venueAddress };
}

export type EventCardData = ReturnType<typeof useEventBodyData>;

export function useEventBodyData(data: EventBodyProps) {
  const event = data.event;
  const now = useSyncExternalStore(subscribeNow, getNow);
  const trackingData = useSyncExternalStore(subscribeTrackingData, getTrackingDataSnapshot);
  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const isMarked = isEventMarked(markedEventsData, event.uid);
  const now_year = now.getFullYear();
  const start_date = new Date(event.started_at);
  const end_date = new Date(event.ended_at);
  const start_year = start_date.getFullYear();
  const start_month = start_date.getMonth() + 1;
  const start_day = start_date.getDate();
  const start_dow = DAY_OF_WEEK[start_date.getDay()];
  const start_time = start_date.getHours() + ':' + ('0' + start_date.getMinutes()).slice(-2);
  const is_today = formatEventDateKey(start_date) === formatEventDateKey(now);
  const has_ended = now.getTime() > end_date.getTime();
  const is_ongoing = now.getTime() >= start_date.getTime() && !has_ended;
  const is_cancelled = !isVisibleEvent(event);
  // もう参加できない。申し込みや「行きたい」を勧めない
  const is_closed = has_ended || is_cancelled;
  const is_new = isEventNew(trackingData, event, now);
  const days_until = Math.round(
    (new Date(start_year, start_date.getMonth(), start_day).getTime()
      - new Date(now_year, now.getMonth(), now.getDate()).getTime()) / 86400000,
  );

  const title = event.title;
  const sub_title = event.catch;
  const { isOnline, placeText, venueText, venueAddress } = getPlace(event);
  const event_url = event.event_url;
  const group_key = event.group_key;
  const group_name = event.group_name;
  const group_image_url = event.group_image_url;
  const is_registered_group = event.is_registered_group;
  const archive_url = event.archive_url;
  const has_group_page = Boolean(group_key) && is_registered_group !== false;
  const is_archive_event = isArchiveEvent(event);
  const keywords = event.keywords ?? [];
  const event_x_search_url = buildEventXSearchUrl(event, start_date, has_ended);
  const x_search_label = getEventXSearchLabel(has_ended);

  const event_map_url = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(event.address || event.place || '');

  const [isDesktopScreenSize] = useMediaQuery("(min-width: 768px)", { ssr: false });
  // どちらも最初の描画から正しい幅で判定する(ssr: false)。既定では最初だけ必ず狭い扱いになり、
  // 共有リンクで開いた直後にシートが一瞬出てしまう。
  // 詳細を右のパネルで開くか。これより狭いと、パネルがカードの星やリンクまで覆って
  // 一覧と見比べられないため、下から出るシートにする。
  const [isSidePanel] = useMediaQuery("(min-width: 1280px)", { ssr: false });

  const cardRef = useRef<HTMLDivElement>(null);
  const [isHighlighted, setIsHighlighted] = useState(false);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    const handleHighlight = () => {
      setIsHighlighted(true);
      clearTimeout(timer);
      timer = setTimeout(() => setIsHighlighted(false), 2000);
    };

    card.addEventListener(EVENT_CARD_HIGHLIGHT_EVENT, handleHighlight);
    return () => {
      card.removeEventListener(EVENT_CARD_HIGHLIGHT_EVENT, handleHighlight);
      clearTimeout(timer);
    };
  }, []);

  const uid = event.uid;
  const [cardToken] = useState(() => Symbol('event-card'));
  const isDetailOpen = useSyncExternalStore(subscribeEventDetail, () => isEventDetailOpenOn(uid, cardToken));
  const openDetail = useCallback(() => {
    openEventDetail(uid);
  }, [uid]);
  const closeDetail = useCallback(() => closeEventDetail(uid), [uid]);

  useEffect(() => registerEventCard(uid, cardToken), [uid, cardToken]);

  useEffect(() => {
    if (isDetailOpen) {
      syncEventDetailHistory(uid, !isSidePanel);
    }
  }, [isDetailOpen, uid, isSidePanel]);

  useEffect(() => {
    const card = cardRef.current;
    card?.addEventListener(EVENT_CARD_OPEN_EVENT, openDetail);
    return () => card?.removeEventListener(EVENT_CARD_OPEN_EVENT, openDetail);
  }, [openDetail]);

  const { isOpen: isMarkPopoverOpen, onOpen: onMarkPopoverOpen, onClose: onMarkPopoverClose } = useDisclosure();
  const toast = useToast();

  const attendanceMarkLabel = is_closed
    ? (isMarked ? '気になる解除' : '気になる')
    : (isMarked ? '行きたいから外す' : '行きたいに追加');
  const attendanceMarkConfirmationText = is_closed ? '気になるに追加しました' : '行きたいに追加しました';
  const attendanceInviteSubtext = is_closed ? '友達にシェアしてみませんか?' : '一緒に行く友達を誘ってみませんか?';
  const nativeShareLabel = is_closed ? '友達にシェア' : NATIVE_SHARE_LABEL;

  const toggleAttendanceMark = (): boolean => {
    const nowMarked = !isMarked;
    updateMarkedEventsData((previous) =>
      nowMarked ? markEvent(previous, event.uid, new Date()) : unmarkEvent(previous, event.uid)
    );
    return nowMarked;
  };

  const handleCardMarkClick = () => {
    const nowMarked = toggleAttendanceMark();
    if (!nowMarked) {
      onMarkPopoverClose();
      return;
    }
    if (has_ended && getRecapReturnYear() !== null) {
      return;
    }
    if (isDesktopScreenSize) {
      onMarkPopoverOpen();
    } else {
      toast({
        position: 'bottom',
        duration: 4000,
        isClosable: true,
        render: ({ onClose: onToastClose }) => (
          <HStack bg={'gray.700'} color={'white'} borderRadius={'md'} px={'4'} py={'3'} boxShadow={'lg'} spacing={'3'}>
            <Text fontSize={'sm'} flex={'1'}>{ attendanceMarkConfirmationText }</Text>
            <Button size={'xs'} onClick={() => {
              if (isNativeShareSupported()) {
                shareEventViaNativeShare(event, toast, onToastClose);
              } else {
                // 通知が出ている間に絞り込みでカードが消えていたら、パネルの代わりにリンクをコピーする
                if (!openEventDetail(uid)) {
                  copyEventLink(buildEventShareUrl(uid), toast);
                }
                onToastClose();
              }
            }}>
              { nativeShareLabel }
            </Button>
          </HStack>
        ),
      });
    }
  };

  return {
    event,
    anchorId: data.anchorId,
    selectedKeyword: data.selectedKeyword,
    onKeywordClick: data.onKeywordClick,
    enableSummarizer: data.enableSummarizer,
    summaryDescriptionYear: data.summaryDescriptionYear,

    now_year,
    start_date,
    end_date,
    start_year,
    start_month,
    start_day,
    start_dow,
    start_time,
    is_today,
    has_ended,
    is_ongoing,
    is_cancelled,
    is_closed,
    is_new,
    days_until,

    title,
    sub_title,
    event_url,
    group_key,
    group_name,
    group_image_url,
    has_group_page,
    is_archive_event,
    archive_url,
    keywords,
    isOnline,
    placeText,
    venueText,
    venueAddress,
    event_map_url,
    event_x_search_url,
    x_search_label,

    isDesktopScreenSize,
    isSidePanel,
    isMarked,
    cardRef,
    isHighlighted,

    isDetailOpen,
    openDetail,
    closeDetail,
    isMarkPopoverOpen,
    onMarkPopoverClose,

    attendanceMarkLabel,
    attendanceMarkConfirmationText,
    attendanceInviteSubtext,
    nativeShareLabel,

    handleCardMarkClick,
    toggleAttendanceMark,
  };
}
