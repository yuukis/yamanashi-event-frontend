import { useState, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useDisclosure, useToast } from "@chakra-ui/react";
import { BellFill, BellSlash, ChevronRight } from '@chakra-icons/bootstrap';
import {
  Box,
  Center,
  Stack,
  HStack,
  Text,
  Button,
  IconButton,
  Switch,
  Spinner,
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverArrow,
  PopoverHeader,
  PopoverCloseButton,
  PopoverBody,
  PopoverFooter
} from '@chakra-ui/react';
import { FaXTwitter } from 'react-icons/fa6';
import { isIOS } from 'react-device-detect';
import { fetchUpcomingEvents } from '../utils/api';
import { useAutoRefresh } from '../utils/autoRefresh';
import { isFutureEvent } from '../utils/eventGroups';
import { sortByStartedAtAsc } from '../utils/eventSort';
import { subscribeNow, getNow } from '../utils/nowTicker';
import { getEventAnchorId } from '../utils/eventAnchors';
import { jumpToAnchor } from '../utils/hashScroll';
import {
  acknowledgeNewEventDot,
  addTrackingRecords,
  dismissNewEvents,
  mergeTrackingData,
  selectNewEventUids,
  selectUnacknowledgedNewEventUids,
} from '../utils/newEventTracking';
import {
  isLocalStorageAvailable,
  subscribeTrackingData,
  getTrackingDataSnapshot,
  updateTrackingData,
} from '../utils/newEventTrackingStore';
import { NOTIFY_ORIGIN, X_ACCOUNT, X_ACCOUNT_URL } from '../utils/site';
import type { ApiEvent } from '../types/events';
import { DayOfWeek } from './DayOfWeek';
import { sendMetric } from '../utils/metrics';

const DAY_OF_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

const NOTIFICATION_EVENT_FIELDS = [
  'uid',
  'title',
  'started_at',
  'updated_at',
  'open_status',
  'group_name',
  'owner_name',
].join(',');

const PUSH_SWITCH_ID = 'web-push-notification-switch';

// 通知サーバーが応答を返さないまま待ち続けると、スイッチが「設定中…」で止まる。
// この時間を過ぎたら失敗として扱う。
const NOTIFY_SERVER_TIMEOUT_MS = 10_000;

function postToNotifyServer(url: string, body: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), NOTIFY_SERVER_TIMEOUT_MS);
  return fetch(url, {
    ...init,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: controller.signal,
  }).finally(() => window.clearTimeout(timeoutId));
}

// 古い Safari の requestPermission は Promise を返さず、結果をコールバックで渡す。
function requestNotificationPermission(): Promise<NotificationPermission> {
  return new Promise((resolve, reject) => {
    const result = Notification.requestPermission(resolve);
    if (result) {
      result.then(resolve, reject);
    }
  });
}

// 左の日付の列に出す値。サイトのイベント一覧の行(EventListRow)と同じ書き方にする。
function getNewEventStartParts(startedAt: string, now: Date) {
  const date = new Date(startedAt);
  const hours = date.getHours();
  const minutes = `${date.getMinutes()}`.padStart(2, '0');

  return {
    year: date.getFullYear() !== now.getFullYear() ? date.getFullYear() : null,
    month: date.getMonth() + 1,
    day: date.getDate(),
    dayOfWeek: DAY_OF_WEEK[date.getDay()],
    time: `${hours}:${minutes}〜`,
  };
}

export function NotificationButton() {

  const [isNotifyAvailable, setIsNotifyAvailable] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const toast = useToast();
  const VAPID = import.meta.env.VITE_PUBLIC_VAPID_KEY as string;
  const API_URL = import.meta.env.VITE_SUBSCRIPTION_API_URL as string;
  const { isOpen, onOpen: openDisclosure, onClose: closeDisclosure } = useDisclosure();

  const [isLocalStorageOk] = useState(() => isLocalStorageAvailable());
  const trackingData = useSyncExternalStore(subscribeTrackingData, getTrackingDataSnapshot);
  const now = useSyncExternalStore(subscribeNow, getNow);
  const [events, setEvents] = useState<ApiEvent[]>([]);

  const isUnmountedRef = useRef(false);

  const loadEvents = async () => {
    const res = await fetchUpcomingEvents(NOTIFICATION_EVENT_FIELDS);
    if (!isUnmountedRef.current) {
      setEvents(res.events);
    }
  };

  useEffect(() => {
    isUnmountedRef.current = false;
    loadEvents().catch(() => {
      // 新着一覧が空のまま表示されるだけなので、取得失敗時は何もしない
    });

    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  useAutoRefresh(loadEvents);

  // 開始済みのイベントは新着にならず(selectNewEventUids)、60秒ごとに
  // 作り直すと下の書き込みも毎回走るため、取得時の時刻で一度だけ絞り込む。
  const candidateEvents = useMemo(() => {
    const fetchedAt = getNow();
    return events.filter((event) => isFutureEvent(event, fetchedAt));
  }, [events]);

  useEffect(() => {
    if (!isLocalStorageOk || candidateEvents.length === 0) {
      return;
    }

    // 60秒ごとのnowティックでは書き込みが走らないよう、依存配列にnowを
    // 含めない(candidateEvents/isLocalStorageOkが変わった時だけ実行)。
    updateTrackingData((previous) => mergeTrackingData(previous, candidateEvents, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateEvents, isLocalStorageOk]);

  const newEvents = useMemo(() => {
    const uids = selectNewEventUids(trackingData, candidateEvents, now);
    return candidateEvents.filter((event) => uids.has(event.uid)).sort(sortByStartedAtAsc);
  }, [trackingData, candidateEvents, now]);

  const unacknowledgedUids = useMemo(
    () => selectUnacknowledgedNewEventUids(trackingData, newEvents.map((event) => event.uid)),
    [trackingData, newEvents],
  );
  const hasDot = isLocalStorageOk && unacknowledgedUids.size > 0;
  // 2桁になるとベルからはみ出すので、10件以上は「9+」にまとめる。
  const badgeLabel = unacknowledgedUids.size > 9 ? '9+' : String(unacknowledgedUids.size);

  const onOpen = () => {
    // 一覧が古いこともあるため、ここでは記録を消さない(整理は取得直後だけ行う)。
    if (isLocalStorageOk && candidateEvents.length > 0) {
      updateTrackingData((previous) => addTrackingRecords(previous, candidateEvents, now));
    }
    sendMetric({ action: 'notify', place: 'open' });
    openDisclosure();
  };

  // 開いた瞬間ではなく閉じたタイミングでacknowledgeし、ベル・項目の
  // ドットを消す(開いている間は見ている本人にドットを見せ続ける)。
  const onClose = () => {
    if (isLocalStorageOk && candidateEvents.length > 0) {
      updateTrackingData((previous) => {
        const newUids = [...selectNewEventUids(previous, candidateEvents, now)];
        return newUids.length > 0 ? acknowledgeNewEventDot(previous, newUids) : previous;
      });
    }
    closeDisclosure();
  };

  const handleClearNewEvents = () => {
    const uids = newEvents.map((event) => event.uid);
    if (uids.length === 0) {
      return;
    }
    updateTrackingData((previous) => acknowledgeNewEventDot(dismissNewEvents(previous, uids), uids));
  };

  const sendSubscriptionToServer = async (subscription: PushSubscription) => {
    const response = await postToNotifyServer(`${API_URL}/subscribe`, JSON.stringify(subscription));
    if (!response.ok) {
      throw new Error('Failed to send subscription to server');
    }
  };

  // サーバーからの削除は結果を待たない(できたら行う)。購読の内容はブラウザで
  // 解除する前に文字列にしておいたものを受け取る。
  const removeSubscriptionFromServer = (subscriptionJson: string) => {
    postToNotifyServer(`${API_URL}/unsubscribe`, subscriptionJson, { keepalive: true }).catch(() => {
      // サーバーに残った購読は、送信時にプッシュの配信元から宛先がないと返されて使われなくなる
    });
  };

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(async (registration) => {
        const subscription = await registration.pushManager.getSubscription();
        setIsNotifyAvailable(!!subscription);
      });
    }
  }, []);

  // ON・OFF の失敗はトーストで知らせる。処理には最大で通知サーバーの待ち時間が
  // かかり、その間にふきだしを閉じられても気づけるようにするため。失敗した
  // ときはスイッチが元の位置に戻るので、トーストが消えたあとも状態は分かる。
  const showPushError = (message: string) => {
    toast({ title: message, status: 'error', duration: 5000, isClosable: true });
  };

  // 通知を受け取れるようにする。ブラウザでの購読とサーバーへの登録の両方が
  // できたときだけ ON にする。サーバーへの登録に失敗したら、ブラウザに購読だけが
  // 残らないよう取り消す(残ると、次に開いたとき実際には届かないのに ON と出る)。
  const enablePush = async () => {
    let permission: NotificationPermission;
    try {
      permission = await requestNotificationPermission();
    } catch {
      showPushError('通知を有効にできませんでした。時間をおいてもう一度お試しください');
      return;
    }
    if (permission !== 'granted') {
      showPushError('通知が許可されませんでした');
      return;
    }

    let subscription: PushSubscription;
    // 開いた直後の状態確認が終わる前に押されると、すでに購読があるのに OFF と
    // 表示されていることがある。そのとき subscribe() は既存の購読を返すので、
    // 取り消してよいのは今回新しく作った購読かどうかを先に確かめておく。
    let hadSubscription: boolean;
    try {
      const registration = await navigator.serviceWorker.ready;
      hadSubscription = !!(await registration.pushManager.getSubscription());
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID),
      });
    } catch {
      showPushError('通知を有効にできませんでした。時間をおいてもう一度お試しください');
      return;
    }

    try {
      await sendSubscriptionToServer(subscription);
    } catch {
      showPushError('通知を有効にできませんでした。時間をおいてもう一度お試しください');
      if (hadSubscription) {
        // 以前からの購読は、サーバーに登録が残っていて届いている可能性があるため
        // 消さない。表示はブラウザの実際の状態(購読あり)に合わせる。
        setIsNotifyAvailable(true);
        return;
      }
      // 取り消しに失敗しても(例外・false のどちらでも)スイッチは OFF のままにする。
      // サーバーには登録されておらず通知は届かないので、ON と出すと「ON なのに
      // 届かない」状態になる。ブラウザに残った購読は、もう一度 ON を押せば
      // subscribe() がそのまま返し、サーバーへの登録が通れば正しく ON になる。
      await subscription.unsubscribe().catch(() => false);
      return;
    }

    setIsNotifyAvailable(true);
    if (!hadSubscription) {
      sendMetric({ action: 'notify', place: 'enable' });
    }
  };

  // 通知を止める。サーバーにつながらない・応答しないときでも止められるよう、
  // ブラウザの購読の解除を先に行い、それができてからサーバーへ削除を送る。
  // 先にサーバーから消すと、ブラウザでの解除に失敗したとき「ON なのに届かない」
  // 状態になるため、この順番にしている。
  const disablePush = async () => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const subscriptionJson = JSON.stringify(subscription);
        const isUnsubscribed = await subscription.unsubscribe();
        if (!isUnsubscribed) {
          throw new Error('Failed to unsubscribe');
        }
        removeSubscriptionFromServer(subscriptionJson);
      }
    } catch {
      showPushError('通知を解除できませんでした。時間をおいてもう一度お試しください');
      return;
    }

    setIsNotifyAvailable(false);
  };

  const handleNotifyButtonClick = async () => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      showPushError('このブラウザは通知に対応していません');
      return;
    }

    setIsLoading(true);
    try {
      if (isNotifyAvailable) {
        await disablePush();
      } else {
        await enablePush();
      }
    } finally {
      setIsLoading(false);
    }
  };

  function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  // iOS のホーム画面に追加して開いたときだけ true になる Safari 独自のプロパティ
  const isNotifyAvailableOnIOS = isIOS && (window.navigator as Navigator & { standalone?: boolean }).standalone;

  return (
    <Popover isOpen={isOpen} onOpen={onOpen} onClose={onClose} placement='bottom-end'>
      <PopoverTrigger>
        <IconButton
          aria-label={hasDot ? `新着イベントの通知が${unacknowledgedUids.size}件あります` : 'Notification'}
          variant={'ghost'}
          icon={isNotifyAvailable ? <BellFill /> : <BellSlash />}
          position={'relative'}
          _after={hasDot ? {
            content: `"${badgeLabel}"`,
            position: 'absolute',
            // 疑似要素はcontent-boxのままなので、縁取りと余白を含めた大きさで指定する。
            boxSizing: 'border-box',
            // 左端を固定し、「9+」のように幅が増えてもベルに被らず右へ伸びるようにする。
            top: '4px',
            left: '21px',
            minW: '16px',
            h: '16px',
            px: '3px',
            borderRadius: 'full',
            bg: 'purple.500',
            color: 'white',
            fontSize: '10px',
            fontWeight: 'bold',
            lineHeight: '12px',
            textAlign: 'center',
            fontVariantNumeric: 'tabular-nums',
            border: '2px solid',
            borderColor: 'bg.surface',
          } : undefined}
        />
      </PopoverTrigger>
      {/* 幅は隣のカレンダーのふきだしと揃える */}
      <PopoverContent w={{base: 'calc(100vw - 24px)', md: '360px'}}>
        <PopoverArrow />
        <PopoverHeader py={'3'}>
          <HStack spacing={'2'} pr={'8'} align={'center'}>
            <HStack spacing={'2'} align={'baseline'} flex={'1'} minW={0}>
              <Text fontSize={'md'} fontWeight={'bold'}>
                新着イベント
              </Text>
              {isLocalStorageOk && newEvents.length > 0 && (
                <Text fontSize={'sm'} color={'fg.muted'}>{newEvents.length}件</Text>
              )}
            </HStack>
            {isLocalStorageOk && newEvents.length > 0 && (
              <Button variant={'ghost'}
                      size={'xs'}
                      fontWeight={'normal'}
                      color={'fg.muted'}
                      onClick={handleClearNewEvents}
                      >
                すべてクリア
              </Button>
            )}
          </HStack>
        </PopoverHeader>
        <PopoverCloseButton top={'3'} />
        {isLocalStorageOk && (
          <PopoverBody px={'2'} py={'1'}>
            {newEvents.length === 0 ? (
              <Stack spacing={'1'} textAlign={'center'} py={'6'} px={'4'}>
                <Text fontSize={'sm'} color={'fg.muted'}>新着イベントはありません</Text>
                <Text fontSize={'xs'} color={'fg.subtle'}>新しく登録されたイベントがここに表示されます</Text>
              </Stack>
            ) : (
              <Stack spacing={'0'} maxH={'260px'} overflowY={'auto'} overflowX={'hidden'}>
                {newEvents.map((event, index) => {
                  const { year, month, day, dayOfWeek, time } = getNewEventStartParts(event.started_at, now);
                  // 空文字のコミュニティ名もないものとして扱う(ウィジェットの行と同じ)。
                  const organizer = event.group_name || event.owner_name;

                  return (
                    <Button key={event.uid}
                            variant={'ghost'}
                            h={'auto'}
                            w={'full'}
                            py={'3'}
                            pl={'4'}
                            pr={'2'}
                            borderRadius={'md'}
                            justifyContent={'flex-start'}
                            alignItems={'center'}
                            data-group
                            _hover={{bg: 'bg.surfaceHover'}}
                            fontWeight={'normal'}
                            whiteSpace={'normal'}
                            textAlign={'left'}
                            position={'relative'}
                            borderBottom={index < newEvents.length - 1 ? '1px solid' : undefined}
                            borderBottomColor={'border.subtle'}
                            onClick={() => {
                              jumpToAnchor(getEventAnchorId(event.uid));
                              onClose();
                            }}
                            >
                      {unacknowledgedUids.has(event.uid) && (
                        // 行の左パディング内に置き、有無で日付や題名の位置がずれないようにする。
                        <Box position={'absolute'} left={'1'} top={'50%'} mt={'-3px'}
                             w={'6px'} h={'6px'} borderRadius={'full'}
                             bg={'purple.500'} aria-hidden
                             data-testid={`new-event-dot-${event.uid}`}
                             />
                      )}
                      <HStack spacing={'3'} align={'center'} w={'full'} minW={0}>
                        <Stack spacing={'0.5'} w={'3.75rem'} flexShrink={0} color={'fg.default'} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {year !== null && (
                            <Text fontSize={'xs'} color={'fg.muted'} lineHeight={'1'}>{year}年</Text>
                          )}
                          <Text fontSize={'lg'} fontFamily={'date'} fontWeight={'extrabold'} lineHeight={'1.1'} letterSpacing={'tight'}>
                            {month}
                            <Text as={'span'} fontFamily={'body'} fontWeight={'normal'} color={'fg.faint'} mx={'0.5'}>/</Text>
                            {day}
                          </Text>
                          <Text fontSize={'xs'} color={'fg.muted'} whiteSpace={'nowrap'}><DayOfWeek dayOfWeek={dayOfWeek} /> {time}</Text>
                        </Stack>
                        <Box flex={'1'} minW={0}>
                          <Text fontSize={'sm'}
                                fontWeight={'bold'}
                                lineHeight={'short'}
                                color={'fg.default'}
                                noOfLines={2}
                                wordBreak={'break-word'}
                                _groupHover={{ color: 'fg.primary' }}
                                >
                            {event.title}
                          </Text>
                          {organizer && (
                            <Text fontSize={'xs'} color={'fg.subtle'} noOfLines={1} mt={'1'}>{organizer}</Text>
                          )}
                        </Box>
                        <ChevronRight alignSelf={'center'} flexShrink={0} boxSize={'3'} color={'fg.faint'} aria-hidden />
                      </HStack>
                    </Button>
                  );
                })}
              </Stack>
            )}
          </PopoverBody>
        )}
        {/* 押せない読むための欄なので、枠線のない淡い地にする(枠の約束) */}
        {(NOTIFY_ORIGIN || X_ACCOUNT_URL) && (
          <PopoverFooter bg={'bg.tint'} borderBottomRadius={'md'} px={'4'} pt={'3'} pb={'3.5'}>
            <Stack spacing={'3'}>
              <Text fontSize={'xs'} fontWeight={'bold'} color={'fg.muted'}>新着を受け取る</Text>
              {NOTIFY_ORIGIN && (
                <HStack spacing={'3'} align={'flex-start'}>
                  <Center boxSize={'8'} flexShrink={0} borderRadius={'lg'} bg={'bg.purpleSubtle'} color={'fg.purple'}>
                    <BellFill boxSize={'3.5'} />
                  </Center>
                  <Box flex={'1'} minW={0}>
                    <Text as={'label'} htmlFor={PUSH_SWITCH_ID} display={'block'} fontSize={'sm'} fontWeight={'bold'}>
                      Webプッシュ通知
                    </Text>
                    {!isIOS || isNotifyAvailableOnIOS ? (
                      <>
                        <Text fontSize={'xs'} color={'fg.muted'} mt={'0.5'}>
                          新しくイベントが登録されたら通知します
                        </Text>
                        {/* 処理中は2行目を「設定中…」に差し替える。スイッチの行に足すと説明文の
                            列が狭まって折り返し、ふきだしの高さが変わるため。両方を同じマス目に
                            重ね、見えない側も場所を残すので、高さは画面幅によらず変わらない。
                            許可の確認やサーバーへの登録に時間がかかることがあるため、処理中で
                            あることを見せる。 */}
                        <Box display={'grid'} mt={'1'}>
                          <Text gridArea={'1 / 1'} fontSize={'11px'} color={'fg.subtle'}
                                visibility={isLoading ? 'hidden' : 'visible'}>
                            環境によっては届かない場合があります
                          </Text>
                          <HStack gridArea={'1 / 1'} spacing={'1'} role={'status'} color={'fg.muted'} alignSelf={'start'}>
                            {isLoading && (
                              <>
                                <Spinner size={'xs'} />
                                <Text fontSize={'11px'} whiteSpace={'nowrap'}>設定中…</Text>
                              </>
                            )}
                          </HStack>
                        </Box>
                      </>
                    ) : (
                      <Text fontSize={'xs'} color={'fg.muted'} mt={'1'} lineHeight={'1.6'}>
                        iPhone では、共有メニューから「ホーム画面に追加」して開くと通知を受け取れます
                      </Text>
                    )}
                  </Box>
                  {(!isIOS || isNotifyAvailableOnIOS) && (
                    <Box mt={'1'} flexShrink={0}>
                      {/* 処理中は disabled 属性ではなく aria-disabled にする(isFocusable)。押した
                          スイッチが disabled になるとブラウザがフォーカスを body へ外し、
                          ふきだしが closeOnBlur で閉じて「設定中…」が見えなくなるため。
                          見た目は disabled と同じで、処理中の操作は受け付けない。 */}
                      <Switch id={PUSH_SWITCH_ID}
                              colorScheme={'primary'}
                              isChecked={isNotifyAvailable}
                              isDisabled={isLoading}
                              isFocusable
                              onChange={handleNotifyButtonClick}
                              />
                    </Box>
                  )}
                </HStack>
              )}
              {NOTIFY_ORIGIN && X_ACCOUNT_URL && <Box h={'1px'} bg={'border.subtle'} />}
              {X_ACCOUNT_URL && (
                <HStack spacing={'3'} align={'center'}>
                  <Center boxSize={'8'} flexShrink={0} borderRadius={'lg'} bg={'bg.muted'}>
                    <FaXTwitter size={14} />
                  </Center>
                  <Box flex={'1'} minW={0}>
                    <Text fontSize={'sm'} fontWeight={'bold'}>X</Text>
                    <Text fontSize={'xs'} color={'fg.muted'} mt={'0.5'}>@{X_ACCOUNT} でお知らせ</Text>
                  </Box>
                  <Button as={'a'}
                          href={X_ACCOUNT_URL}
                          target={'_blank'}
                          rel={'noopener'}
                          aria-label={`X(@${X_ACCOUNT})をフォロー`}
                          leftIcon={<FaXTwitter />}
                          iconSpacing={'1'}
                          size={'xs'}
                          flexShrink={0}
                          variant={'tool'}
                          >
                    Follow
                  </Button>
                </HStack>
              )}
            </Stack>
          </PopoverFooter>
        )}
      </PopoverContent>
    </Popover>
  );
}
