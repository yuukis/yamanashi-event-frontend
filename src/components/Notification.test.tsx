import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { NotificationButton } from './Notification';
import { makeEvent } from '../test/fixtures';
import { getTrackingDataSnapshot, updateTrackingData } from '../utils/newEventTrackingStore';
import { addTrackingRecords, type NewEventTrackingData } from '../utils/newEventTracking';
import { fetchUpcomingEvents } from '../utils/api';
import { jumpToAnchor } from '../utils/hashScroll';
import { getEventAnchorId } from '../utils/eventAnchors';
import type { EventWithGroup } from '../types/events';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');
const EMPTY_TRACKING_DATA: NewEventTrackingData = { version: 1, records: {}, dismissedUids: [], acknowledgedDotUids: [] };

vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));

vi.mock('../utils/api', () => ({
  fetchUpcomingEvents: vi.fn(),
}));

vi.mock('../utils/hashScroll', () => ({
  jumpToAnchor: vi.fn(),
}));

vi.mock('../utils/newEventTracking', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/newEventTracking')>();
  return { ...actual, addTrackingRecords: vi.fn(actual.addTrackingRecords) };
});

function makeFutureEvent(overrides: Partial<EventWithGroup> = {}) {
  return makeEvent({
    started_at: '2026-01-15T10:00:00+09:00',
    ended_at: '2026-01-15T12:00:00+09:00',
    updated_at: '2026-01-09T00:00:00+09:00',
    open_status: 'open',
    ...overrides,
  });
}

function mockFetchEvents(events: EventWithGroup[]) {
  vi.mocked(fetchUpcomingEvents).mockResolvedValue({ events, lastModified: null });
}

// メッセージがトーストとして出ていることを確かめる(ふきだしの中の文言とは区別する)。
async function expectToast(message: string) {
  await waitFor(() => {
    const matches = screen.queryAllByText(message);
    expect(matches.some((element) => element.closest('.chakra-toast__inner'))).toBe(true);
  });
}

function openPopover() {
  fireEvent.click(screen.getByRole('button', { name: /Notification|新着イベントの通知が\d+件あります/ }));
}

describe('NotificationButton', () => {
  beforeEach(() => {
    updateTrackingData(() => EMPTY_TRACKING_DATA);
    mockFetchEvents([]);
    vi.mocked(jumpToAnchor).mockClear();
  });

  it('shows "新着イベント" as the popover title', async () => {
    renderWithChakra(<NotificationButton />);
    openPopover();

    expect(await screen.findByText('新着イベント')).toBeInTheDocument();
  });

  it('shows the empty-state message without the count or the clear button when there are no new events', async () => {
    renderWithChakra(<NotificationButton />);
    openPopover();

    expect(await screen.findByText('新着イベントはありません')).toBeInTheDocument();
    expect(screen.getByText('新しく登録されたイベントがここに表示されます')).toBeInTheDocument();
    expect(screen.queryByText(/^\d+件$/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'すべてクリア' })).not.toBeInTheDocument();
  });

  it('shows the number of new events next to the title', async () => {
    mockFetchEvents([
      makeFutureEvent({ uid: 'e1', title: 'First' }),
      makeFutureEvent({ uid: 'e2', title: 'Second' }),
    ]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    await screen.findByText('First');
    expect(screen.getByText('2件')).toBeInTheDocument();
  });

  it('shows the "Webプッシュ通知" title above the notify description', async () => {
    renderWithChakra(<NotificationButton />);
    openPopover();

    expect(await screen.findByText('Webプッシュ通知')).toBeInTheDocument();
  });

  it('lists a new event with its start date/time, title and community, and jumps to it on click', async () => {
    mockFetchEvents([makeFutureEvent({
      uid: 'e1',
      title: '甲府もくもく会',
      group_name: 'もくもくコミュニティ',
      started_at: '2026-01-15T19:00:00+09:00',
    })]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    expect(await screen.findByText('甲府もくもく会')).toBeInTheDocument();
    // 「/」だけ細字にしているため、「1/15」は要素をまたいで並ぶ。
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === '1/15')).toBeInTheDocument();
    // 週末だけ曜日に色を付けるため、曜日は時刻と別の要素に分かれている。
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === '木 19:00〜')).toBeInTheDocument();
    expect(screen.getByText('もくもくコミュニティ')).toBeInTheDocument();

    fireEvent.click(screen.getByText('甲府もくもく会'));

    expect(jumpToAnchor).toHaveBeenCalledWith(getEventAnchorId('e1'));
  });

  it('shows the year above the date only for an event in another year', async () => {
    mockFetchEvents([
      makeFutureEvent({ uid: 'e1', title: 'This Year', started_at: '2026-01-15T10:00:00+09:00' }),
      makeFutureEvent({ uid: 'e2', title: 'Next Year', started_at: '2027-01-15T10:00:00+09:00' }),
    ]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    await screen.findByText('Next Year');
    expect(screen.getAllByText(/^\d{4}年$/)).toHaveLength(1);
    expect(screen.getByText('2027年')).toBeInTheDocument();
  });

  it('shows the owner name when the event has no community', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'e1', title: 'Solo Event', group_name: null, owner_name: '主催者さん' })]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    await screen.findByText('Solo Event');
    expect(screen.getByText('主催者さん')).toBeInTheDocument();
  });

  it('shows the owner name when the community name is empty', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'e1', title: 'Blank Group Event', group_name: '', owner_name: '主催者さん' })]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    await screen.findByText('Blank Group Event');
    expect(screen.getByText('主催者さん')).toBeInTheDocument();
  });

  it('shows a progress indicator and disables the switch while the push setting is being changed', async () => {
    let resolvePermission: (value: NotificationPermission) => void = () => {};
    const permission = new Promise<NotificationPermission>((resolve) => { resolvePermission = resolve; });
    const requestPermission = vi.fn(() => permission);
    vi.stubGlobal('Notification', { requestPermission });
    Object.defineProperty(navigator, 'serviceWorker', { value: { ready: new Promise(() => {}) }, configurable: true });

    renderWithChakra(<NotificationButton />);
    openPopover();

    const pushSwitch = await screen.findByRole('checkbox', { name: 'Webプッシュ通知' });
    pushSwitch.focus();
    fireEvent.click(pushSwitch);

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('設定中…');
    // ふきだしの高さを変えないよう、「設定中…」は説明の2行目と同じ場所に重ねて出し、
    // 2行目は場所を残したまま隠す(スイッチの行には足さない)。
    const caption = screen.getByText('環境によっては届かない場合があります');
    expect(caption).not.toBeVisible();
    expect(status.parentElement).toBe(caption.parentElement);
    expect(status).not.toContainElement(pushSwitch);
    // disabled 属性を付けるとブラウザがフォーカスを外し、ふきだしが閉じてしまう。
    // 操作だけを止め、フォーカスはスイッチに残す。
    expect(pushSwitch).toHaveAttribute('aria-disabled', 'true');
    expect(pushSwitch).not.toBeDisabled();
    expect(pushSwitch).toHaveFocus();

    // 処理中にもう一度押しても、許可の確認を重ねて始めない。
    fireEvent.click(pushSwitch);
    expect(requestPermission).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePermission('denied');
    });

    expect(screen.queryByText('設定中…')).not.toBeInTheDocument();
    expect(caption).toBeVisible();
    expect(pushSwitch).not.toHaveAttribute('aria-disabled', 'true');
    // 以前は alert() だった。ほかの失敗と同じくトーストで知らせる。
    await expectToast('通知が許可されませんでした');

    vi.unstubAllGlobals();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (navigator as any).serviceWorker;
  });

  it('sorts new events by start time ascending', async () => {
    mockFetchEvents([
      makeFutureEvent({ uid: 'later', title: 'Later Event', started_at: '2026-01-20T10:00:00+09:00' }),
      makeFutureEvent({ uid: 'earlier', title: 'Earlier Event', started_at: '2026-01-12T10:00:00+09:00' }),
    ]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    await screen.findByText('Earlier Event');

    const titles = screen.getAllByText(/Event$/).map((el) => el.textContent);
    expect(titles).toEqual(['Earlier Event', 'Later Event']);
  });

  it('excludes an event that has already started', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'started', title: 'Already Started', started_at: '2026-01-09T10:00:00+09:00' })]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    expect(await screen.findByText('新着イベントはありません')).toBeInTheDocument();
    expect(screen.queryByText('Already Started')).not.toBeInTheDocument();
  });

  it('excludes an event whose updated_at is more than 7 days old', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'stale', title: 'Stale Event', updated_at: '2026-01-01T00:00:00+09:00' })]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    expect(await screen.findByText('新着イベントはありません')).toBeInTheDocument();
    expect(screen.queryByText('Stale Event')).not.toBeInTheDocument();
  });

  it('removes the event from the list when the clear button is clicked', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'e1', title: 'Clearable Event' })]);
    renderWithChakra(<NotificationButton />);
    openPopover();

    await screen.findByText('Clearable Event');
    fireEvent.click(await screen.findByRole('button', { name: 'すべてクリア' }));

    expect(screen.queryByText('Clearable Event')).not.toBeInTheDocument();
    expect(screen.getByText('新着イベントはありません')).toBeInTheDocument();
  });

  it('keeps the bell dot and per-item dot visible while open, and clears both once the popover is closed', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'e1', title: 'Dot Event' })]);
    renderWithChakra(<NotificationButton />);

    await screen.findByRole('button', { name: '新着イベントの通知が1件あります' });

    fireEvent.click(screen.getByRole('button', { name: '新着イベントの通知が1件あります' }));
    await screen.findByText('Dot Event');

    expect(screen.getByRole('button', { name: '新着イベントの通知が1件あります' })).toBeInTheDocument();
    expect(screen.getByTestId('new-event-dot-e1')).toBeInTheDocument();

    // ポップオーバーは開くアニメーションが始まるまで隠れている(押せない)ため、閉じるボタンが出るのを待つ
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('button', { name: '新着イベントの通知が1件あります' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Notification' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Notification' }));
    await screen.findByText('Dot Event');
    expect(screen.queryByTestId('new-event-dot-e1')).not.toBeInTheDocument();
  });

  it('tells how many new events are unseen on the bell, and folds ten or more into 9+', async () => {
    mockFetchEvents(Array.from({ length: 3 }, (_, i) => makeFutureEvent({ uid: `e${i}`, title: `Event ${i}` })));
    const { unmount } = renderWithChakra(<NotificationButton />);
    await screen.findByRole('button', { name: '新着イベントの通知が3件あります' });
    unmount();
    updateTrackingData(() => EMPTY_TRACKING_DATA);

    mockFetchEvents(Array.from({ length: 12 }, (_, i) => makeFutureEvent({ uid: `f${i}`, title: `Event ${i}` })));
    renderWithChakra(<NotificationButton />);
    await screen.findByRole('button', { name: '新着イベントの通知が12件あります' });
    // jsdomは疑似要素の算出スタイルを返さないため、差し込まれたスタイルで確かめる。
    const css = [...document.querySelectorAll('style')].map((style) => style.textContent).join('');
    expect(css).toContain('content:"9+"');
    expect(css).not.toContain('content:"12"');
  });

  it('runs addTrackingRecords exactly once when the popover is opened with a single click', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'e1', title: 'Event' })]);
    renderWithChakra(<NotificationButton />);

    await screen.findByRole('button', { name: '新着イベントの通知が1件あります' });
    vi.mocked(addTrackingRecords).mockClear();

    openPopover();
    await screen.findByText('Event');

    // PopoverTrigger自身がクリックでonOpenを呼ぶため、IconButton側にも
    // onClickを付けると二重に走ってしまう回帰を防ぐ(ちょうど1回であること)。
    expect(addTrackingRecords).toHaveBeenCalledTimes(1);
  });

  it('keeps what another tab dismissed when the popover is opened with an older list', async () => {
    mockFetchEvents([makeFutureEvent({ uid: 'e1', title: 'Event' })]);
    renderWithChakra(<NotificationButton />);
    await screen.findByRole('button', { name: '新着イベントの通知が1件あります' });

    // 別のタブが、このタブの一覧にまだないイベントを記録して消去した状態。
    act(() => {
      updateTrackingData((previous) => ({
        ...previous,
        records: { ...previous.records, e2: { firstSeenAt: FIXED_NOW.toISOString() } },
        dismissedUids: ['e2'],
        acknowledgedDotUids: ['e2'],
      }));
    });
    openPopover();
    await screen.findByText('Event');

    const data = getTrackingDataSnapshot();
    expect(data.records).toHaveProperty('e2');
    expect(data.dismissedUids).toEqual(['e2']);
    expect(data.acknowledgedDotUids).toEqual(['e2']);
  });

  it('hides the new-events area when LocalStorage is unavailable, but keeps the description and notify switch', async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });

    renderWithChakra(<NotificationButton />);
    openPopover();

    await screen.findByText('新着イベント');
    expect(screen.queryByText('新着イベントはありません')).not.toBeInTheDocument();
    expect(screen.getByText(/新しくイベントが登録されたら通知します/)).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: 'Webプッシュ通知' })).toBeInTheDocument();

    setItemSpy.mockRestore();
  });

  it('requests only the fields it actually uses', async () => {
    renderWithChakra(<NotificationButton />);

    await screen.findByRole('button', { name: 'Notification' });

    expect(fetchUpcomingEvents).toHaveBeenCalledWith('uid,title,started_at,updated_at,open_status,group_name,owner_name');
  });
});

describe('NotificationButton push switch when the notification server cannot be reached', () => {
  type FakeSubscription = { endpoint: string; unsubscribe: ReturnType<typeof vi.fn> };

  function makeSubscription(unsubscribe = vi.fn().mockResolvedValue(true)): FakeSubscription {
    return { endpoint: 'https://push.example.com/abc', unsubscribe };
  }

  // ブラウザのプッシュ購読と、通知サーバーへの送信(fetch)を差し替える。
  function setUpPush({ existing, created, fetchImpl, requestPermission }: {
    existing: FakeSubscription | null;
    created?: FakeSubscription;
    fetchImpl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
    requestPermission?: (callback?: (permission: NotificationPermission) => void) => Promise<NotificationPermission> | undefined;
  }) {
    const pushManager = {
      getSubscription: vi.fn().mockResolvedValue(existing),
      subscribe: vi.fn().mockResolvedValue(created),
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve({ pushManager }) },
      configurable: true,
    });
    vi.stubGlobal('Notification', { requestPermission: vi.fn(requestPermission ?? (() => Promise.resolve('granted'))) });
    vi.stubEnv('VITE_PUBLIC_VAPID_KEY', 'BEl62iUYgUivxIkv');
    const fetchMock = vi.fn(fetchImpl);
    vi.stubGlobal('fetch', fetchMock);
    return { pushManager, fetchMock };
  }

  const unreachable = () => Promise.reject(new TypeError('Failed to fetch'));
  // 接続は受け付けるが応答を返さないサーバー。中断されたときだけ失敗する。
  const neverAnswers = (_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });

  beforeEach(() => {
    updateTrackingData(() => EMPTY_TRACKING_DATA);
    mockFetchEvents([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (navigator as any).serviceWorker;
  });

  async function openAndFindSwitch(expectedChecked: boolean) {
    renderWithChakra(<NotificationButton />);
    openPopover();
    const pushSwitch = await screen.findByRole('checkbox', { name: 'Webプッシュ通知' });
    await waitFor(() => expect(pushSwitch).toHaveProperty('checked', expectedChecked));
    return pushSwitch;
  }

  it('still turns notifications off by unsubscribing in the browser', async () => {
    const subscription = makeSubscription();
    const { fetchMock } = setUpPush({ existing: subscription, fetchImpl: unreachable });
    const pushSwitch = await openAndFindSwitch(true);

    fireEvent.click(pushSwitch);

    await waitFor(() => expect(pushSwitch).toHaveProperty('checked', false));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/unsubscribe$/), expect.anything());
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(screen.queryByText(/できませんでした/)).not.toBeInTheDocument();
  });

  it('turns notifications off even when the server never answers, unsubscribing in the browser first', async () => {
    const subscription = makeSubscription();
    const { fetchMock } = setUpPush({ existing: subscription, fetchImpl: neverAnswers });
    const pushSwitch = await openAndFindSwitch(true);

    fireEvent.click(pushSwitch);

    await waitFor(() => expect(pushSwitch).toHaveProperty('checked', false));
    expect(pushSwitch).not.toHaveAttribute('aria-disabled', 'true');
    expect(subscription.unsubscribe.mock.invocationCallOrder[0])
      .toBeLessThan(fetchMock.mock.invocationCallOrder[0]);
  });

  it('keeps the switch on, leaves the server untouched and explains when the browser itself fails to unsubscribe', async () => {
    const subscription = makeSubscription(vi.fn().mockRejectedValue(new Error('unsubscribe failed')));
    const { fetchMock } = setUpPush({ existing: subscription, fetchImpl: () => Promise.resolve(new Response('{}')) });
    const pushSwitch = await openAndFindSwitch(true);

    fireEvent.click(pushSwitch);

    await expectToast('通知を解除できませんでした。時間をおいてもう一度お試しください');
    expect(pushSwitch).toHaveProperty('checked', true);
    expect(pushSwitch).not.toHaveAttribute('aria-disabled', 'true');
    // サーバーから先に消すと「ON なのに届かない」状態になるため、送らない。
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringMatching(/\/unsubscribe$/), expect.anything());
  });

  it('treats a browser that reports it could not unsubscribe as a failure', async () => {
    const subscription = makeSubscription(vi.fn().mockResolvedValue(false));
    setUpPush({ existing: subscription, fetchImpl: () => Promise.resolve(new Response('{}')) });
    const pushSwitch = await openAndFindSwitch(true);

    fireEvent.click(pushSwitch);

    await expectToast('通知を解除できませんでした。時間をおいてもう一度お試しください');
    expect(pushSwitch).toHaveProperty('checked', true);
  });

  it('withdraws the browser subscription and explains when turning on fails on the server', async () => {
    const created = makeSubscription();
    setUpPush({ existing: null, created, fetchImpl: unreachable });
    const pushSwitch = await openAndFindSwitch(false);

    fireEvent.click(pushSwitch);

    await expectToast('通知を有効にできませんでした。時間をおいてもう一度お試しください');
    expect(created.unsubscribe).toHaveBeenCalled();
    expect(pushSwitch).toHaveProperty('checked', false);
  });

  it('gives up turning on after a while when the server never answers, and withdraws the browser subscription', async () => {
    const created = makeSubscription();
    setUpPush({ existing: null, created, fetchImpl: neverAnswers });
    const pushSwitch = await openAndFindSwitch(false);

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fireEvent.click(pushSwitch);
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('設定中…'));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });

      await expectToast('通知を有効にできませんでした。時間をおいてもう一度お試しください');
      expect(created.unsubscribe).toHaveBeenCalled();
      expect(pushSwitch).toHaveProperty('checked', false);
      expect(pushSwitch).not.toHaveAttribute('aria-disabled', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a subscription that already existed when turning on fails on the server', async () => {
    const existing = makeSubscription();
    let resolveReady: (value: unknown) => void = () => {};
    const pushManager = {
      getSubscription: vi.fn().mockResolvedValue(existing),
      // すでに購読があると、ブラウザは新しく作らず既存の購読を返す。
      subscribe: vi.fn().mockResolvedValue(existing),
    };
    setUpPush({ existing: null, fetchImpl: unreachable });
    // 開いた直後の状態確認がまだ終わっておらず、購読があるのに OFF と出ている状態。
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: new Promise((resolve) => { resolveReady = resolve; }) },
      configurable: true,
    });
    renderWithChakra(<NotificationButton />);
    openPopover();
    const pushSwitch = await screen.findByRole('checkbox', { name: 'Webプッシュ通知' });
    expect(pushSwitch).toHaveProperty('checked', false);

    fireEvent.click(pushSwitch);
    await act(async () => {
      resolveReady({ pushManager });
    });

    await expectToast('通知を有効にできませんでした。時間をおいてもう一度お試しください');
    expect(existing.unsubscribe).not.toHaveBeenCalled();
    await waitFor(() => expect(pushSwitch).toHaveProperty('checked', true));
  });

  it('explains when asking for permission itself fails', async () => {
    const { pushManager } = setUpPush({
      existing: null,
      fetchImpl: () => Promise.resolve(new Response('{}')),
      requestPermission: () => { throw new Error('requestPermission failed'); },
    });
    const pushSwitch = await openAndFindSwitch(false);

    fireEvent.click(pushSwitch);

    await expectToast('通知を有効にできませんでした。時間をおいてもう一度お試しください');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(pushSwitch).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('accepts the callback-style permission request of older Safari', async () => {
    const created = makeSubscription();
    setUpPush({
      existing: null,
      created,
      fetchImpl: () => Promise.resolve(new Response('{}')),
      requestPermission: (callback) => {
        callback?.('granted');
        return undefined;
      },
    });
    const pushSwitch = await openAndFindSwitch(false);

    fireEvent.click(pushSwitch);

    await waitFor(() => expect(pushSwitch).toHaveProperty('checked', true));
  });

  it('still reports a failure with a toast when the popover was closed while waiting', async () => {
    const subscription = makeSubscription(vi.fn().mockRejectedValue(new Error('unsubscribe failed')));
    let resolveReady: (value: unknown) => void = () => {};
    const pushManager = { getSubscription: vi.fn().mockResolvedValue(subscription), subscribe: vi.fn() };
    setUpPush({ existing: subscription, fetchImpl: () => Promise.resolve(new Response('{}')) });
    // 初回の状態確認は済ませ、操作時の ready だけを待たせる。
    const pushSwitch = await openAndFindSwitch(true);
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { get ready() { return new Promise((resolve) => { resolveReady = resolve; }); } },
      configurable: true,
    });

    fireEvent.click(pushSwitch);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    await act(async () => {
      resolveReady({ pushManager });
    });

    await expectToast('通知を解除できませんでした。時間をおいてもう一度お試しください');
  });

  it('tells a browser without notification support with a toast instead of alert()', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderWithChakra(<NotificationButton />);
    openPopover();

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Webプッシュ通知' }));

    await expectToast('このブラウザは通知に対応していません');
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it('turns notifications on when the server accepts the subscription', async () => {
    const created = makeSubscription();
    setUpPush({ existing: null, created, fetchImpl: () => Promise.resolve(new Response('{}')) });
    const pushSwitch = await openAndFindSwitch(false);

    fireEvent.click(pushSwitch);

    await waitFor(() => expect(pushSwitch).toHaveProperty('checked', true));
    expect(created.unsubscribe).not.toHaveBeenCalled();
    expect(screen.queryByText(/できませんでした/)).not.toBeInTheDocument();
  });
});
