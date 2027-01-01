import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, act, within, cleanup } from '@testing-library/react';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import { makeEvent } from '../test/fixtures';
import { EventListCard } from './EventListCard';
import { closeEventDetail, getOpenEventDetailUid } from '../utils/eventDetailStore';
import { fetchEventDescription } from '../utils/api';
import { sendEventPageMetric, sendOutboundMetric } from '../utils/metrics';

// 使われ方の計測(#158)が、カード・詳細パネル・長押しメニューのどこで送られるか

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));

vi.mock('./useEventSummarizerSupport', () => ({
  useEventSummarizerSupport: () => false,
}));

vi.mock('../utils/api', () => ({
  fetchEventDescription: vi.fn(),
}));

vi.mock('../utils/metrics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/metrics')>()),
  sendEventPageMetric: vi.fn(),
  sendOutboundMetric: vi.fn(),
}));

const event = makeEvent({
  uid: 'event_2@connpass.com',
  title: '甲府もくもく会 #2',
  group_key: 'kofu-mokumoku',
  event_url: 'https://kofu.connpass.com/event/2/',
  started_at: '2026-01-15T19:00:00+09:00',
  ended_at: '2026-01-15T21:00:00+09:00',
});

const getCardButton = () => screen.getByRole('button', { name: `${event.title} の詳細を見る` });

// 元ページへのリンクが、どの面のどのリンクとして数えられるか(数える処理は src/utils/metrics.ts)
function metricOf(link: HTMLElement) {
  const surface = link.closest<HTMLElement>('[data-metric-surface]');
  return {
    link: link.dataset.metricLink,
    surface: surface?.dataset.metricSurface,
    uid: surface?.dataset.metricEvent,
  };
}

beforeEach(() => {
  vi.mocked(fetchEventDescription).mockReset().mockResolvedValue('<p>説明の本文です。</p>');
});

afterEach(async () => {
  window.history.replaceState(null, '');
  cleanup();
  await new Promise((resolve) => setTimeout(resolve));
  const uid = getOpenEventDetailUid();
  if (uid) {
    act(() => closeEventDetail(uid));
  }
});

describe('使われ方の計測', () => {
  it('カードを押して詳細パネルを開いたときだけ数え、閉じたときは数えない', async () => {
    mockMatchMedia(true);
    renderWithChakra(<EventListCard event={event} />);

    fireEvent.click(getCardButton());
    await screen.findByRole('dialog', { name: 'イベントの詳細' });
    expect(sendEventPageMetric).toHaveBeenCalledWith('panel-open', event);

    fireEvent.click(getCardButton());
    expect(sendEventPageMetric).toHaveBeenCalledTimes(1);
  });

  it('カードの「イベントページ」は、カードの直行リンクとして数える', () => {
    mockMatchMedia(true);
    renderWithChakra(<EventListCard event={event} />);
    const link = screen.getByRole('link', { name: `${event.title} のイベントページを開く（新しいタブ）` });
    expect(metricOf(link)).toEqual({ link: 'direct', surface: 'card', uid: event.uid });
  });

  it('詳細パネルの申し込みボタンと情報元のロゴは、パネルのリンクとして数える', async () => {
    mockMatchMedia(true);
    renderWithChakra(<EventListCard event={event} />);
    fireEvent.click(getCardButton());
    const panel = await screen.findByRole('dialog', { name: 'イベントの詳細' });
    await waitFor(() => expect(fetchEventDescription).toHaveBeenCalled());

    expect(metricOf(within(panel).getByRole('link', { name: '詳細・申し込みへ' })))
      .toEqual({ link: 'button', surface: 'panel', uid: event.uid });
    expect(metricOf(within(panel).getByRole('link', { name: 'connpass' })))
      .toEqual({ link: 'source', surface: 'panel', uid: event.uid });
  });

  describe('長押しのメニュー', () => {
    const touch = { pointerType: 'touch', isPrimary: true, clientX: 10, clientY: 10 };

    beforeEach(() => {
      mockMatchMedia(false);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('開いたときと、元ページへの項目を押したときに数える', () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      renderWithChakra(<EventListCard event={event} />);
      fireEvent.pointerDown(getCardButton(), touch);
      act(() => { vi.advanceTimersByTime(500); });
      expect(sendEventPageMetric).toHaveBeenCalledWith('menu-open', event);

      const menu = screen.getByRole('dialog');
      fireEvent.click(within(menu).getByRole('button', { name: '詳細・申し込みへ' }));
      expect(sendOutboundMetric).toHaveBeenCalledWith('menu', 'button', event);
      expect(windowOpenSpy).toHaveBeenCalledWith(event.event_url, '_blank', 'noopener');
      // 長押しはパネルを開いたことにしない
      expect(sendEventPageMetric).not.toHaveBeenCalledWith('panel-open', expect.anything());
    });
  });
});
