import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent, within } from '@testing-library/react';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import { ICalendarButton } from './Site';
import { makeEvent } from '../test/fixtures';
import { fetchEvents } from '../utils/api';
import { jumpToAnchor } from '../utils/hashScroll';
import { getEventAnchorId, getEventDateAnchorId } from '../utils/eventAnchors';
import { updateMarkedEventsData } from '../utils/markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA, markEvent } from '../utils/markedEvents';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));

vi.mock('../utils/api', () => ({
  fetchEvents: vi.fn(),
}));

vi.mock('../utils/hashScroll', () => ({
  jumpToAnchor: vi.fn(),
}));

function mockEvents(events: ReturnType<typeof makeEvent>[]) {
  vi.mocked(fetchEvents).mockResolvedValue({ events, lastModified: null });
}

function renderButton() {
  renderWithChakra(<ICalendarButton />);
  return screen.getByRole('button');
}

async function expectAccessibleName(button: HTMLElement, name: string) {
  await waitFor(() => expect(button).toHaveAccessibleName(name));
}

// Popover content mounts with `visibility: hidden` during its entrance
// transition, which `getByRole` treats as inaccessible; `findByRole` polls
// (with real timers) until the transition settles before returning it.
async function openIcalPopover() {
  const button = renderButton();
  await expectAccessibleName(button, 'イベントカレンダー');
  fireEvent.click(button);
  return screen.findByRole('button', { name: 'お使いのカレンダーアプリでも見られます' });
}

async function openAndExpandIcalPanel() {
  const discoveryLink = await openIcalPopover();
  fireEvent.click(discoveryLink);
}

describe('ICalendarButton', () => {
  beforeEach(() => {
    vi.mocked(fetchEvents).mockReset();
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the normal state with no border or dot when there is no event today', async () => {
    mockEvents([]);
    const button = renderButton();

    await expectAccessibleName(button, 'イベントカレンダー');
    expect(screen.queryByTestId('header-ongoing-dot')).not.toBeInTheDocument();
  });

  it('shows a highlighted border but no dot for an event happening later today', async () => {
    mockEvents([makeEvent({
      started_at: '2026-01-10T18:00:00+09:00',
      ended_at: '2026-01-10T20:00:00+09:00',
    })]);
    const button = renderButton();

    await expectAccessibleName(button, '本日開催のイベントがあります');
    expect(screen.queryByTestId('header-ongoing-dot')).not.toBeInTheDocument();
  });

  it('shows the border and a pulsing dot for an event currently in progress', async () => {
    mockEvents([makeEvent({
      started_at: '2026-01-10T11:00:00+09:00',
      ended_at: '2026-01-10T13:00:00+09:00',
    })]);
    const button = renderButton();

    await expectAccessibleName(button, '開催中のイベントがあります');
    expect(screen.getByTestId('header-ongoing-dot')).toBeInTheDocument();
  });

  it('reverts to the normal state once the event has ended', async () => {
    mockEvents([makeEvent({
      started_at: '2026-01-10T08:00:00+09:00',
      ended_at: '2026-01-10T09:00:00+09:00',
    })]);
    const button = renderButton();

    await expectAccessibleName(button, 'イベントカレンダー');
    expect(screen.queryByTestId('header-ongoing-dot')).not.toBeInTheDocument();
  });

  it('shows days without events as plain numbers in the popover calendar', async () => {
    mockEvents([makeEvent({ uid: 'e1', started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00' })]);
    await openIcalPopover();

    // 押せないイベントのない日は、白い地と枠を出さない(枠の約束)
    const emptyDay = getComputedStyle(await screen.findByLabelText('1月14日'));
    expect(emptyDay.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(emptyDay.borderTopColor).toBe('rgba(0, 0, 0, 0)');
    // イベントのある日は、淡い地用の濃い緑(secondary.400)
    expect(getComputedStyle(await screen.findByLabelText('1月15日 イベントあり')).backgroundColor).toBe('rgb(174, 226, 152)');
  });

  it('keeps the popover open and the focus on the button when stepping to the last month', async () => {
    mockEvents([makeEvent({ uid: 'feb', started_at: '2026-02-05T19:00:00+09:00', ended_at: '2026-02-05T21:00:00+09:00' })]);
    await openIcalPopover();

    const nextButton = screen.getByRole('button', { name: '次月を表示' });
    await waitFor(() => expect(nextButton).not.toHaveAttribute('aria-disabled'));
    nextButton.focus();
    fireEvent.click(nextButton);

    expect(await screen.findByText('2026年2月')).toBeInTheDocument();
    // disabled にするとブラウザがフォーカスを body へ外し、closeOnBlur で閉じてしまう。
    expect(nextButton).not.toBeDisabled();
    expect(nextButton).toHaveAttribute('aria-disabled', 'true');
    expect(nextButton).toHaveFocus();
    expect(screen.getByRole('button', { name: 'お使いのカレンダーアプリでも見られます' })).toBeInTheDocument();

    fireEvent.click(nextButton);
    expect(screen.getByText('2026年2月')).toBeInTheDocument();
  });

  it('limits month navigation to the range of the fetched events, beyond one month', async () => {
    mockEvents([
      makeEvent({ uid: 'past', started_at: '2025-10-20T19:00:00+09:00', ended_at: '2025-10-20T21:00:00+09:00' }),
      makeEvent({ uid: 'future', started_at: '2026-03-05T19:00:00+09:00', ended_at: '2026-03-05T21:00:00+09:00' }),
    ]);
    await openIcalPopover();

    const nextButton = screen.getByRole('button', { name: '次月を表示' });
    const prevButton = screen.getByRole('button', { name: '前月を表示' });
    await waitFor(() => expect(nextButton).not.toHaveAttribute('aria-disabled'));

    fireEvent.click(nextButton);
    fireEvent.click(nextButton);
    expect(await screen.findByText('2026年3月')).toBeInTheDocument();
    expect(nextButton).toHaveAttribute('aria-disabled', 'true');

    for (let i = 0; i < 5; i++) {
      fireEvent.click(prevButton);
    }
    expect(screen.getByText('2025年10月')).toBeInTheDocument();
    expect(prevButton).toHaveAttribute('aria-disabled', 'true');
  });

  it('scrolls inside the popover body so its bottom stays reachable under the fixed header', async () => {
    mockEvents([]);
    const discoveryLink = await openIcalPopover();

    const body = discoveryLink.closest('.chakra-popover__body');
    expect(body).not.toBeNull();
    expect(getComputedStyle(body as Element).overflowY).toBe('auto');
  });

  describe('the "今日" button', () => {
    it('appears only while another month is shown, and brings the popover back to this month without closing it', async () => {
      mockEvents([makeEvent({ uid: 'feb', started_at: '2026-02-05T19:00:00+09:00', ended_at: '2026-02-05T21:00:00+09:00' })]);
      await openIcalPopover();

      const nextButton = screen.getByRole('button', { name: '次月を表示' });
      await waitFor(() => expect(nextButton).not.toHaveAttribute('aria-disabled'));
      expect(screen.queryByRole('button', { name: '今日' })).not.toBeInTheDocument();

      fireEvent.click(nextButton);
      expect(await screen.findByText('2026年2月')).toBeInTheDocument();

      const todayButton = screen.getByRole('button', { name: '今日' });
      todayButton.focus();
      fireEvent.click(todayButton);

      const monthLabel = await screen.findByText('2026年1月');
      expect(screen.queryByRole('button', { name: '今日' })).not.toBeInTheDocument();
      // 消えるボタンから見出しへフォーカスを移し、closeOnBlur で閉じないようにしている。
      expect(monthLabel).toHaveFocus();
      expect(screen.getByRole('button', { name: 'お使いのカレンダーアプリでも見られます' })).toBeInTheDocument();
    });
  });

  describe('pressing a day with events', () => {
    const DAY_EVENTS = [
      makeEvent({ uid: 'late', title: '夜の勉強会', group_name: '甲府もくもく会', started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00' }),
      makeEvent({ uid: 'early', title: '朝のもくもく会', group_name: '', owner_name: '主催者さん', started_at: '2026-01-15T10:00:00+09:00', ended_at: '2026-01-15T12:00:00+09:00' }),
    ];

    beforeEach(() => {
      vi.mocked(jumpToAnchor).mockClear();
    });

    afterEach(() => {
      mockMatchMedia(false);
    });

    it('lists the events of the day in the popover on a device without hover, and jumps only when a row is pressed', async () => {
      mockMatchMedia(false);
      mockEvents(DAY_EVENTS);
      await openIcalPopover();

      const day = await screen.findByRole('button', { name: '1月15日 イベントあり' });
      fireEvent.click(day);

      const list = screen.getByRole('region', { name: '1月15日のイベント' });
      expect(day).toHaveAttribute('aria-pressed', 'true');
      expect(jumpToAnchor).not.toHaveBeenCalled();
      expect(list).toHaveTextContent('1月15日(木)');
      expect(list).toHaveTextContent('2件');
      expect(list).not.toHaveTextContent('開催済み');
      // 開始時刻の順に並べ、コミュニティ名が空なら主催者名を出す。
      const rows = within(list).getAllByRole('button');
      expect(rows[0]).toHaveTextContent('10:00〜朝のもくもく会主催者さん');
      expect(rows[1]).toHaveTextContent('19:00〜夜の勉強会甲府もくもく会');

      fireEvent.click(rows[1]);
      expect(jumpToAnchor).toHaveBeenCalledWith(getEventAnchorId('late'));
    });

    it('星を付けたイベントのある日はそう伝え、一覧ではそのイベントにだけ星を添える', async () => {
      mockMatchMedia(false);
      mockEvents(DAY_EVENTS);
      updateMarkedEventsData(() => markEvent(EMPTY_MARKED_EVENTS_DATA, 'late', new Date()));
      try {
        await openIcalPopover();

        fireEvent.click(await screen.findByRole('button', { name: '1月15日 イベントあり 星を付けたイベントあり' }));

        const rows = within(screen.getByRole('region', { name: '1月15日のイベント' })).getAllByRole('button');
        expect(within(rows[0]).queryByRole('img', { name: '星' })).not.toBeInTheDocument();
        expect(within(rows[1]).getByRole('img', { name: '星' })).toBeInTheDocument();
      } finally {
        updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
      }
    });

    it('closes the list when the same day is pressed again', async () => {
      mockMatchMedia(false);
      mockEvents(DAY_EVENTS);
      await openIcalPopover();

      const day = await screen.findByRole('button', { name: '1月15日 イベントあり' });
      fireEvent.click(day);
      fireEvent.click(day);

      expect(screen.queryByRole('region', { name: '1月15日のイベント' })).not.toBeInTheDocument();
      expect(day).toHaveAttribute('aria-pressed', 'false');
    });

    it('marks a day before today as already held', async () => {
      mockMatchMedia(false);
      mockEvents([makeEvent({ uid: 'past', title: '先週の会', started_at: '2026-01-05T19:00:00+09:00', ended_at: '2026-01-05T21:00:00+09:00' })]);
      await openIcalPopover();

      fireEvent.click(await screen.findByRole('button', { name: '1月5日 イベントあり' }));

      expect(screen.getByRole('region', { name: '1月5日のイベント' })).toHaveTextContent('1件・開催済み');
    });

    it('jumps straight to the day on a device with hover, as before', async () => {
      mockMatchMedia(true);
      mockEvents(DAY_EVENTS);
      await openIcalPopover();

      const day = await screen.findByRole('button', { name: '1月15日 イベントあり' });
      expect(day).not.toHaveAttribute('aria-pressed');
      fireEvent.click(day);

      expect(jumpToAnchor).toHaveBeenCalledWith(getEventDateAnchorId('2026-01-15'));
      expect(screen.queryByRole('region', { name: '1月15日のイベント' })).not.toBeInTheDocument();
    });
  });

  describe('external calendar registration panel', () => {
    it('stays collapsed behind a discovery link until it is clicked', async () => {
      mockEvents([]);
      const discoveryLink = await openIcalPopover();

      expect(discoveryLink).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Google カレンダーに登録する' })).not.toBeInTheDocument();
    });

    it('reveals the Google/Outlook/Apple links and the iCalendar URL once expanded', async () => {
      mockEvents([]);
      await openAndExpandIcalPanel();

      expect(screen.getByRole('link', { name: 'Google カレンダーに登録する' }))
        .toHaveAttribute('href', 'https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2Fhub.yamanashi.dev%2Fevent.ics');
      expect(screen.getByRole('link', { name: 'Outlook に登録する' }))
        .toHaveAttribute('href', 'https://outlook.live.com/calendar/0/addfromweb?url=https%3A%2F%2Fhub.yamanashi.dev%2Fevent.ics&name=IT%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88%20-%20%E5%B1%B1%E6%A2%A8%E7%9C%8C');
      expect(screen.getByRole('link', { name: 'Apple カレンダーに登録する' }))
        .toHaveAttribute('href', 'webcal://hub.yamanashi.dev/event.ics');
      expect(screen.getByRole('textbox')).toHaveValue('https://hub.yamanashi.dev/event.ics');
    });

    it('copies the iCalendar URL to the clipboard and reverts the confirmation after a delay', async () => {
      mockEvents([]);
      const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      await openAndExpandIcalPanel();

      const copyButton = screen.getByRole('button', { name: 'iCalendar URLをコピー' });
      const initialIcon = copyButton.innerHTML;

      fireEvent.click(copyButton);

      expect(writeTextSpy).toHaveBeenCalledWith('https://hub.yamanashi.dev/event.ics');
      await waitFor(() => expect(copyButton.innerHTML).not.toBe(initialIcon));
      await waitFor(() => expect(copyButton.innerHTML).toBe(initialIcon), { timeout: 2500 });

      writeTextSpy.mockRestore();
    });

    it('resets the copied confirmation if a later copy attempt fails after an earlier success', async () => {
      mockEvents([]);
      const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText')
        .mockResolvedValueOnce()
        .mockRejectedValueOnce(new Error('denied'));
      await openAndExpandIcalPanel();

      const copyButton = screen.getByRole('button', { name: 'iCalendar URLをコピー' });
      const initialIcon = copyButton.innerHTML;
      const input = screen.getByRole('textbox') as HTMLInputElement;

      fireEvent.click(copyButton);
      await waitFor(() => expect(copyButton.innerHTML).not.toBe(initialIcon));

      fireEvent.click(copyButton);
      await waitFor(() => expect(input.selectionEnd).toBe(input.value.length));
      expect(copyButton.innerHTML).toBe(initialIcon);

      writeTextSpy.mockRestore();
    });

    it('falls back to selecting the URL text when the Clipboard API is unavailable', async () => {
      mockEvents([]);
      const originalClipboard = navigator.clipboard;
      Reflect.deleteProperty(navigator, 'clipboard');

      await openAndExpandIcalPanel();

      const copyButton = screen.getByRole('button', { name: 'iCalendar URLをコピー' });
      const input = screen.getByRole('textbox') as HTMLInputElement;

      fireEvent.click(copyButton);

      expect(input.selectionStart).toBe(0);
      expect(input.selectionEnd).toBe(input.value.length);

      Object.defineProperty(navigator, 'clipboard', { value: originalClipboard, configurable: true });
    });
  });
});
