import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Slides from './Slides';
import { makeEvent, makeGroup } from '../test/fixtures';
import { LINK_TAB_SWITCH_WINDOW_MS } from '../utils/fullscreen';
import { fetchGroups, fetchUpcomingEvents } from '../utils/api';
import type { ApiEvent } from '../types/events';

vi.mock('../utils/api', () => ({
  fetchGroups: vi.fn(),
  fetchUpcomingEvents: vi.fn(),
}));

const INTERVAL_MS = 10000;

const SOON = makeEvent({
  uid: 'soon',
  title: '甲斐国もくもく会 #34',
  started_at: '2026-12-27T13:30:00+09:00',
  ended_at: '2026-12-27T17:00:00+09:00',
  place: '山梨県立図書館',
  group_key: 'kainokuni',
  group_name: '甲斐国もくもく会',
  image_url: 'https://media.example.com/soon.png',
});
const LATER = makeEvent({
  uid: 'later',
  title: 'SORACOM UG 山梨 #2',
  started_at: '2027-01-16T13:00:00+09:00',
  ended_at: '2027-01-16T17:00:00+09:00',
  group_key: 'soracomug',
  group_name: 'SORACOM UG 山梨',
});
const ONGOING = makeEvent({
  uid: 'ongoing',
  title: '今まさに開催中の勉強会',
  started_at: '2026-12-21T09:00:00+09:00',
  ended_at: '2026-12-21T12:00:00+09:00',
});

function mockEvents(events: ApiEvent[]) {
  vi.mocked(fetchUpcomingEvents).mockResolvedValue({ events, lastModified: null });
}

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function renderSlides(path = '/slides') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Slides />
    </MemoryRouter>,
  );
  await flush();
}

async function advanceSlides(count: number) {
  for (let i = 0; i < count; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    });
  }
}

// 切り替えで出ていくスライドが外れるまで待つ
async function finishTransition() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
}

describe('Slides', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T10:00:00+09:00'));
    vi.mocked(fetchUpcomingEvents).mockReset();
    vi.mocked(fetchGroups).mockReset().mockResolvedValue([
      makeGroup({ key: 'kainokuni', title: '甲斐国もくもく会', image_url: 'https://media.example.com/logo.png' }),
    ]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts with the list of upcoming events, leaving out the one being held now', async () => {
    mockEvents([ONGOING, LATER, SOON]);
    await renderSlides();

    expect(screen.getByRole('heading', { name: 'これからの山梨のテックイベント' })).toBeInTheDocument();
    const titles = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(titles).toEqual(['甲斐国もくもく会 #34', 'SORACOM UG 山梨 #2']);
    expect(screen.getByText('全2件')).toBeInTheDocument();
    expect(screen.getByText('あと6日')).toHaveClass('is-soon');
    expect(screen.getByText('あと26日')).not.toHaveClass('is-soon');
  });

  it('advances to one slide per event, then the closing slide, then back to the list', async () => {
    mockEvents([SOON, LATER]);
    await renderSlides();

    await advanceSlides(1);
    expect(screen.getByRole('heading', { level: 2, name: '甲斐国もくもく会 #34' })).toBeInTheDocument();
    // 数字と「月」「日」は大きさを変えるため別の要素。まとめた文字で確かめる。
    expect(document.querySelector('.slides-event-date')).toHaveTextContent('12月27日(日)');
    expect(screen.getByText('13:30 – 17:00')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '2件中1件目' })).toBeInTheDocument();
    expect(screen.getByTitle('参加申込ページの QR コード')).toBeInTheDocument();

    await advanceSlides(2);
    expect(screen.getByText('サイトを開く')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '4 / 4' })).toBeInTheDocument();

    await advanceSlides(1);
    expect(screen.getByRole('heading', { name: 'これからの山梨のテックイベント' })).toBeInTheDocument();
  });

  it('uses the interval given in the URL', async () => {
    mockEvents([SOON]);
    await renderSlides('/slides?interval=30');

    await advanceSlides(2);
    expect(screen.getByRole('heading', { name: 'これからの山梨のテックイベント' })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(screen.getByText('これからのイベント')).toBeInTheDocument();
  });

  it('splits a long list into pages of five', async () => {
    mockEvents(Array.from({ length: 6 }, (_, i) => makeEvent({
      uid: `e${i}`,
      title: `イベント${i + 1}`,
      started_at: `2027-01-${String(i + 10).padStart(2, '0')}T13:00:00+09:00`,
      ended_at: `2027-01-${String(i + 10).padStart(2, '0')}T17:00:00+09:00`,
    })));
    await renderSlides();

    expect(screen.getByText('全6件')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '2枚中1枚目' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(5);

    await advanceSlides(1);
    await finishTransition();
    expect(screen.getByText('全6件')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '2枚中2枚目' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('shows the municipality before the venue, leaving the community to the event slide', async () => {
    mockEvents([makeEvent({ ...SOON, address: '山梨県甲府市北口２丁目８−１' })]);
    await renderSlides();

    expect(document.querySelector('.slides-row-meta')).toHaveTextContent(/^甲府市 · 山梨県立図書館$/);

    await advanceSlides(1);
    expect(screen.getByText('会場').nextElementSibling).toHaveTextContent('甲府市 · 山梨県立図書館');
    expect(screen.getByText('主催').nextElementSibling).toHaveTextContent('甲斐国もくもく会');
  });

  it('shows which community the slides are narrowed to', async () => {
    mockEvents([SOON, LATER]);
    await renderSlides('/slides?group=kainokuni');

    expect(screen.getByText('コミュニティ: 甲斐国もくもく会 · 全1件')).toBeInTheDocument();
  });

  it('says so when there is no upcoming event', async () => {
    mockEvents([ONGOING]);
    await renderSlides();

    expect(screen.getByRole('heading', { name: '現在予定されているイベントはありません' })).toBeInTheDocument();
  });

  it('falls back to the community logo, then to the QR code alone, when images fail to load', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(1);

    const image = document.querySelector('.slides-event-photo img')!;
    expect(image).toHaveAttribute('src', 'https://media.example.com/soon.png');
    fireEvent.error(image);
    expect(document.querySelector('.slides-event-photo img')).toHaveAttribute('src', 'https://media.example.com/logo.png');
    fireEvent.error(document.querySelector('.slides-event-photo img')!);
    expect(document.querySelector('.slides-event-photo')).toBeNull();
    expect(document.querySelector('.slides-qr.is-alone')).not.toBeNull();
  });

  it('shows an error when the first load fails', async () => {
    vi.mocked(fetchUpcomingEvents).mockRejectedValue(new Error('Network Error'));
    await renderSlides();

    expect(screen.getByRole('heading', { name: 'イベント情報を取得できませんでした' })).toBeInTheDocument();
  });

  it('moves with the arrow keys and pauses with Space', async () => {
    mockEvents([SOON, LATER]);
    await renderSlides();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('img', { name: '2件中1件目' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('サイトを開く')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByText('一時停止中')).toBeInTheDocument();
    await advanceSlides(3);
    expect(screen.getByText('サイトを開く')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.queryByText('一時停止中')).not.toBeInTheDocument();
    await advanceSlides(1);
    expect(screen.getByRole('heading', { name: 'これからの山梨のテックイベント' })).toBeInTheDocument();
  });

  it('can be operated from the control bar, which shows while the mouse moves', async () => {
    mockEvents([SOON]);
    await renderSlides();

    const toolbar = screen.getByRole('toolbar', { name: 'スライドの操作' });
    expect(toolbar).not.toHaveClass('is-visible');
    fireEvent.pointerMove(window);
    expect(toolbar).toHaveClass('is-visible');

    fireEvent.click(screen.getByRole('button', { name: '次のスライド' }));
    expect(screen.getByText('これからのイベント')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '自動送りを一時停止' }));
    expect(screen.getByRole('button', { name: '自動送りを再開' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '前のスライド' }));
    expect(screen.getByText('全1件')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(toolbar).not.toHaveClass('is-visible');
  });

  it('shows the community logo beside the organizer, and drops it when it cannot be loaded', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(1);

    const logo = document.querySelector('.slides-group-logo img')!;
    expect(logo).toHaveAttribute('src', 'https://media.example.com/logo.png');
    fireEvent.error(logo);
    expect(document.querySelector('.slides-group-logo')).toBeNull();
    expect(screen.getByText('主催').nextElementSibling).toHaveTextContent('甲斐国もくもく会');
  });

  it('puts the site logo in the body of the closing slide instead of the corner', async () => {
    mockEvents([SOON]);
    await renderSlides();
    expect(document.querySelector('.slides-logo-layer')).toHaveAttribute('aria-hidden', 'false');

    await advanceSlides(2);
    expect(screen.getByText('サイトを開く')).toBeInTheDocument();
    expect(document.querySelector('.slides-logo-layer')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.slides-closing-brand')).not.toBeNull();
  });

  it('shows each control button with its key', async () => {
    mockEvents([SOON]);
    await renderSlides();

    const tipOf = (name: string) => screen.getByRole('button', { name }).querySelector('.slides-controls-tip');
    expect(tipOf('前のスライド')).toHaveTextContent('前へ←');
    expect(tipOf('自動送りを一時停止')).toHaveTextContent('一時停止Space');
    expect(tipOf('次のスライド')).toHaveTextContent('次へ→');
    expect(tipOf('ライト表示に切り替え')).toHaveTextContent('ライト表示T');
  });

  it('lays the Fuji-coloured ground under the slide, sized to the same scale', async () => {
    mockEvents([SOON]);
    await renderSlides();

    // 下の余白を富士山の色で塗る層。位置は CSS で拡大率から決めるので、拡大率を渡していることを見る
    const base = document.querySelector('.slides-fuji-base');
    expect(base).toHaveAttribute('aria-hidden', 'true');
    const root = document.querySelector<HTMLElement>('.slides-root')!;
    const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    expect(root.style.getPropertyValue('--slides-scale')).toBe(String(scale));
  });

  it('switches between dark and light from the control bar, without restarting the slides', async () => {
    mockEvents([SOON]);
    await renderSlides();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('これからのイベント')).toBeInTheDocument();

    const root = document.querySelector('.slides-root')!;
    expect(root).not.toHaveClass('is-light');

    fireEvent.click(screen.getByRole('button', { name: 'ライト表示に切り替え' }));
    expect(document.querySelector('.slides-root')).toHaveClass('is-light');
    expect(screen.getByText('これからのイベント')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'ダーク表示に切り替え' }));
    expect(document.querySelector('.slides-root')).not.toHaveClass('is-light');
  });

  it('does not keep focus on a control button pressed with the mouse, but does with the keyboard', async () => {
    mockEvents([SOON]);
    await renderSlides();

    const pause = screen.getByRole('button', { name: '自動送りを一時停止' });
    pause.focus();
    fireEvent.click(pause, { detail: 1 });
    expect(document.activeElement).not.toBe(pause);

    const resume = screen.getByRole('button', { name: '自動送りを再開' });
    resume.focus();
    fireEvent.click(resume, { detail: 0 });
    expect(document.activeElement).toBe(resume);
  });

  it('switches between dark and light with T, even in full-width input mode', async () => {
    mockEvents([SOON]);
    await renderSlides();

    fireEvent.keyDown(window, { key: 't', code: 'KeyT' });
    expect(document.querySelector('.slides-root')).toHaveClass('is-light');

    fireEvent.keyDown(window, { key: 'Process', code: 'KeyT' });
    expect(document.querySelector('.slides-root')).not.toHaveClass('is-light');
  });

  it('starts in light when the URL asks for it', async () => {
    mockEvents([SOON]);
    await renderSlides('/slides?theme=light');

    expect(document.querySelector('.slides-root')).toHaveClass('is-light');
    expect(screen.getByRole('button', { name: 'ダーク表示に切り替え' })).toBeInTheDocument();
  });

  it('opens the event page in a new tab from the QR code, at the same URL as the code', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(1);

    const link = screen.getByRole('link', { name: '参加申込ページを開く' });
    expect(link).toHaveAttribute('href', SOON.event_url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toContainElement(screen.getByTitle('参加申込ページの QR コード'));
  });

  it('pauses when the event page is opened from the QR code', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(1);

    fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
    expect(screen.getByText('一時停止中')).toBeInTheDocument();
    await advanceSlides(3);
    expect(screen.getByText('これからのイベント')).toBeInTheDocument();

    // もう一度開いても止まったまま(再開はしない)
    fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
    expect(screen.getByText('一時停止中')).toBeInTheDocument();
  });

  describe('fullscreen after opening a link', () => {
    let fullscreenElement: Element | null;

    let isHidden: boolean;

    function leaveFullscreen() {
      act(() => {
        fullscreenElement = null;
        document.dispatchEvent(new Event('fullscreenchange'));
      });
    }

    function setHidden(hidden: boolean) {
      isHidden = hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }

    // 開いたタブへ移って戻ってくる。ブラウザーはこのとき全画面を外す。
    function visitOpenedTab() {
      setHidden(true);
      leaveFullscreen();
      setHidden(false);
    }

    beforeEach(() => {
      isHidden = false;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => isHidden });
      fullscreenElement = document.documentElement;
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreenElement });
      document.documentElement.requestFullscreen = vi.fn(async () => {
        fullscreenElement = document.documentElement;
        document.dispatchEvent(new Event('fullscreenchange'));
      });
    });

    afterEach(() => {
      // @ts-expect-error テスト用に足したものを消す
      delete document.fullscreenElement;
      // @ts-expect-error テスト用に足したものを消す
      delete document.documentElement.requestFullscreen;
      // @ts-expect-error テスト用に足したものを消す(jsdom の値に戻す)
      delete document.hidden;
    });

    it('goes back to fullscreen on the first resume, and only once', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      visitOpenedTab();

      fireEvent.keyDown(window, { key: ' ', code: 'Space' });
      await flush();
      expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('一時停止中')).not.toBeInTheDocument();

      leaveFullscreen();
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
    });

    it('also goes back with the arrow keys and the control bar', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      visitOpenedTab();
      fireEvent.click(screen.getByRole('button', { name: '次のスライド' }));
      expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
    });

    it('does not go back when fullscreen was left without opening a link, as with Esc', async () => {
      mockEvents([SOON]);
      await renderSlides();

      leaveFullscreen();
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    });

    it('still goes back when a second link is opened before resuming', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      visitOpenedTab();
      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      setHidden(true);
      setHidden(false);

      fireEvent.keyDown(window, { key: ' ', code: 'Space' });
      expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
    });

    it('does not go back when the tab never moved, as with a middle click, even after leaving with Esc', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      // 裏にタブが開くだけなので、このタブは表に出たまま全画面も外れない
      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      // 後で自分で Esc を押して抜ける
      leaveFullscreen();
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    });

    it('does not go back when the tab is hidden long after a middle click, even after leaving with Esc', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      // 裏にタブが開くだけで、このタブは表に出たまま。自動送りも止まったまま見続ける
      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(LINK_TAB_SWITCH_WINDOW_MS + 1);
      });
      // 自分で Esc を押して抜け、しばらくして画面ロックなどで裏に回り、また戻る
      leaveFullscreen();
      setHidden(true);
      setHidden(false);

      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    });

    it('does not go back when the tab comes back still in fullscreen', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      // タブは裏に回ったが、全画面は外れなかった。そのあと自分で Esc を押して抜ける
      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      setHidden(true);
      setHidden(false);
      leaveFullscreen();

      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    });

    it('forgets on the first action, so a later Esc is not undone', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      // 全画面のまま、タブを移らずに操作を続ける
      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      fireEvent.keyDown(window, { key: ' ', code: 'Space' });

      // 後でほかの理由でタブが裏に回り、さらに自分で抜けても戻さない
      setHidden(true);
      setHidden(false);
      leaveFullscreen();
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    });

    it('does not go fullscreen when the link was opened outside fullscreen', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);
      leaveFullscreen();

      fireEvent.click(screen.getByRole('link', { name: '参加申込ページを開く' }));
      setHidden(true);
      setHidden(false);
      fireEvent.keyDown(window, { key: ' ', code: 'Space' });
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    });
  });

  it('links the closing QR code to the site, and pauses when it is opened', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(2);

    const link = screen.getByRole('link', { name: 'サイトを開く' });
    expect(link).toHaveAttribute('href', 'https://hub.yamanashi.dev/');
    expect(link).toHaveAttribute('target', '_blank');
    fireEvent.click(link);
    expect(screen.getByText('一時停止中')).toBeInTheDocument();
  });

  it('does not pause on a click outside the links', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(1);

    fireEvent.click(screen.getByText('主催'));
    expect(screen.queryByText('一時停止中')).not.toBeInTheDocument();
  });

  it('takes the focus off the opened link, so Space resumes the slides', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(1);

    const link = screen.getByRole('link', { name: '参加申込ページを開く' });
    link.focus();
    fireEvent.click(link);
    expect(screen.getByText('一時停止中')).toBeInTheDocument();
    expect(link).not.toHaveFocus();

    fireEvent.keyDown(document.activeElement ?? window, { key: ' ' });
    expect(screen.queryByText('一時停止中')).not.toBeInTheDocument();
  });

  it('shows the first three keywords of the event beside the countdown', async () => {
    mockEvents([{ ...SOON, keywords: ['もくもく会', 'オンライン', 'LT会', 'AI'] }]);
    await renderSlides();
    await advanceSlides(1);

    const tags = screen.getByRole('list', { name: 'キーワード' });
    expect(within(tags).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['もくもく会', 'オンライン', 'LT会']);
  });

  it('shows no keyword list for an event without keywords', async () => {
    mockEvents([{ ...SOON, keywords: [] }]);
    await renderSlides();
    await advanceSlides(1);

    expect(screen.queryByRole('list', { name: 'キーワード' })).not.toBeInTheDocument();
  });

  describe('tapping the screen', () => {
    // jsdom には画面の配置がないので、スライドの位置と幅を決めておく
    // 画面全体(.slides-root)の位置と幅。縦向きのタブレットを想定し、スライドの上下に余白がある。
    function tap(clientX: number, pointerType = 'touch', on: 'slide' | 'band' = 'slide') {
      const root = document.querySelector('.slides-root')!;
      vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 768, top: 0, height: 1024, right: 768, bottom: 1024, x: 0, y: 0, toJSON: () => ({}) });
      const target = on === 'band' ? root : document.querySelector('.slides-slide')!;
      fireEvent.pointerDown(target, { pointerType });
      fireEvent.click(target, { clientX });
    }

    it('turns forward on the right and back on the left third', async () => {
      mockEvents([SOON]);
      await renderSlides();

      tap(700);
      expect(screen.getByText('これからのイベント')).toBeInTheDocument();
      tap(100);
      expect(screen.getByRole('region', { name: '1 / 3' })).toBeInTheDocument();
    });

    it('also turns on a tap in the empty band around the slide', async () => {
      mockEvents([SOON]);
      await renderSlides();

      tap(700, 'touch', 'band');
      expect(screen.getByText('これからのイベント')).toBeInTheDocument();
      tap(50, 'touch', 'band');
      expect(screen.getByRole('region', { name: '1 / 3' })).toBeInTheDocument();
    });

    it('does not turn on a tap on the control bar', async () => {
      mockEvents([SOON]);
      await renderSlides();

      const pause = screen.getByRole('button', { name: '自動送りを一時停止' });
      fireEvent.pointerDown(pause, { pointerType: 'touch' });
      fireEvent.click(pause, { clientX: 700 });
      expect(screen.getByRole('region', { name: '1 / 3' })).toBeInTheDocument();
      expect(screen.getByText('一時停止中')).toBeInTheDocument();
    });

    it('does not turn on a mouse click', async () => {
      mockEvents([SOON]);
      await renderSlides();

      tap(700, 'mouse');
      expect(screen.getByRole('region', { name: '1 / 3' })).toBeInTheDocument();
    });

    it('opens the QR code link on a tap instead of turning the slide', async () => {
      mockEvents([SOON]);
      await renderSlides();
      await advanceSlides(1);

      const link = screen.getByRole('link', { name: '参加申込ページを開く' });
      fireEvent.pointerDown(link, { pointerType: 'touch' });
      fireEvent.click(link, { clientX: 800 });
      expect(screen.getByText('これからのイベント')).toBeInTheDocument();
      expect(screen.getByText('一時停止中')).toBeInTheDocument();
    });
  });

  it('lays out an event slide as date and countdown, time, title, catch, then keywords', async () => {
    mockEvents([{ ...SOON, catch: '毎月最終日曜日に開催', keywords: ['もくもく会'] }]);
    await renderSlides();
    await advanceSlides(1);

    const main = document.querySelector('.slides-event-main')!;
    const order = Array.from(main.children).map((child) => child.className.split(' ')[0]);
    expect(order).toEqual([
      'slides-event-when',
      'slides-event-time',
      'slides-display',
      'slides-event-catch',
      'slides-event-tags',
      'slides-event-facts',
    ]);
    expect(within(main.querySelector('.slides-event-when') as HTMLElement).getByText('あと6日')).toBeInTheDocument();
  });

  it('keeps the previous slide only while it leaves, hidden from screen readers', async () => {
    mockEvents([SOON]);
    await renderSlides();
    expect(document.querySelector('.is-entering')).toBeNull();

    await advanceSlides(1);
    const [leaving, entering] = document.querySelectorAll('.slides-slide');
    expect(leaving).toHaveClass('is-leaving', 'to-next');
    expect(leaving).toHaveAttribute('aria-hidden', 'true');
    expect(entering).toHaveClass('is-entering', 'to-next');
    expect(screen.getAllByRole('region')).toEqual([entering]);

    await finishTransition();
    expect(document.querySelectorAll('.slides-slide')).toHaveLength(1);
    expect(entering).toBeInTheDocument();
  });

  it('moves the other way when going back, also from the list to the closing slide', async () => {
    mockEvents([SOON]);
    await renderSlides();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('region', { name: '3 / 3' })).toHaveClass('is-closing', 'to-prev');
    await finishTransition();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('region', { name: '1 / 3' })).toHaveClass('to-next');
  });

  it('keeps the heading and dots in place between event slides, but not from the list or to the closing slide', async () => {
    mockEvents([SOON, LATER]);
    await renderSlides();

    await advanceSlides(1);
    expect(screen.getByRole('region')).not.toHaveClass('keeps-head');
    await advanceSlides(1);
    expect(screen.getByRole('region')).toHaveClass('keeps-head');
    await advanceSlides(1);
    expect(screen.getByRole('region')).not.toHaveClass('keeps-head');
  });

  it('also keeps the heading and dots in place between the pages of the list', async () => {
    mockEvents(Array.from({ length: 6 }, (_, i) => makeEvent({
      uid: `e${i}`,
      title: `イベント${i + 1}`,
      started_at: `2027-01-${String(i + 10).padStart(2, '0')}T13:00:00+09:00`,
      ended_at: `2027-01-${String(i + 10).padStart(2, '0')}T17:00:00+09:00`,
    })));
    await renderSlides();

    await advanceSlides(1);
    expect(screen.getByRole('region', { name: '2 / 9' })).toHaveClass('is-list', 'keeps-head');
    await finishTransition();
    // 一覧から 1 件ずつのスライドへは、見出しも一緒に動かす
    await advanceSlides(1);
    expect(screen.getByRole('region', { name: '3 / 9' })).not.toHaveClass('keeps-head');
    await finishTransition();
    // 戻るときも同じ
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('region', { name: '1 / 9' })).toHaveClass('is-list', 'keeps-head', 'to-prev');
  });

  it('marks the position with dots, and shows none for a single event', async () => {
    mockEvents([SOON]);
    await renderSlides();
    await advanceSlides(1);

    expect(screen.getByText('これからのイベント')).toBeInTheDocument();
    expect(document.querySelector('.slides-dots')).toBeNull();
  });

  it('shows the Fuji silhouette at the bottom, and the site URL only on the closing slide', async () => {
    mockEvents([SOON]);
    await renderSlides();

    expect(document.querySelector('.slides-fuji')).not.toBeNull();
    expect(screen.queryByText('hub.yamanashi.dev')).not.toBeInTheDocument();

    await advanceSlides(2);
    expect(screen.getByText('hub.yamanashi.dev')).toHaveClass('slides-closing-url');
  });

  it('writes the list dates as on the site cards, with the weekday in parentheses', async () => {
    mockEvents([SOON]);
    await renderSlides();

    expect(document.querySelector('.slides-row-date')).toHaveTextContent(/^12\/27$/);
    expect(document.querySelector('.slides-row-time')).toHaveTextContent('(日) 13:30〜');
  });
});
