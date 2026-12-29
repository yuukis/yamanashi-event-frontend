import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithChakra } from '../test/test-utils';
import { makeEvent } from '../test/fixtures';
import { fetchEvents, fetchGroups, fetchUpcomingEvents } from '../utils/api';
import { AUTO_REFRESH_INTERVAL_MS } from '../utils/autoRefresh';
import { settleAfterListRendered } from '../utils/hashScroll';
import { updateMarkedEventsData } from '../utils/markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA, markEvent, unmarkEvent } from '../utils/markedEvents';
import Root from './Root';

vi.mock('../utils/api', () => ({
  fetchEvents: vi.fn(),
  fetchGroups: vi.fn(),
  fetchUpcomingEvents: vi.fn(),
}));

vi.mock('../utils/hashScroll', async (importOriginal) => ({
  ...await importOriginal<typeof import('../utils/hashScroll')>(),
  settleAfterListRendered: vi.fn(),
}));

const FIRST = makeEvent({ uid: 'first', title: '最初のイベント', started_at: '2026-01-20T10:00:00+09:00', ended_at: '2026-01-20T12:00:00+09:00' });
const ADDED = makeEvent({ uid: 'added', title: '追加されたイベント', started_at: '2026-01-21T10:00:00+09:00', ended_at: '2026-01-21T12:00:00+09:00' });

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  // 描画後の effect が予約する requestAnimationFrame まで進める。
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
}

async function renderRoot() {
  renderWithChakra(<MemoryRouter><Root /></MemoryRouter>);
  await advance(1000);
}

describe('Root auto refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T12:00:00+09:00'));
    vi.mocked(fetchEvents).mockReset().mockResolvedValue({ events: [FIRST], lastModified: null });
    vi.mocked(fetchUpcomingEvents).mockReset().mockResolvedValue({ events: [FIRST], lastModified: null });
    vi.mocked(fetchGroups).mockReset().mockResolvedValue([]);
    vi.mocked(settleAfterListRendered).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a newly published event without reloading or scrolling', async () => {
    await renderRoot();
    expect(screen.getAllByText('最初のイベント').length).toBeGreaterThan(0);
    expect(screen.queryByText('追加されたイベント')).not.toBeInTheDocument();
    expect(settleAfterListRendered).toHaveBeenCalledTimes(1);

    vi.mocked(fetchUpcomingEvents).mockClear();
    vi.mocked(fetchEvents).mockResolvedValue({ events: [FIRST, ADDED], lastModified: null });
    await advance(AUTO_REFRESH_INTERVAL_MS);

    expect(screen.getAllByText('追加されたイベント').length).toBeGreaterThan(0);
    expect(fetchUpcomingEvents).toHaveBeenCalled();
    expect(settleAfterListRendered).toHaveBeenCalledTimes(1);
  });

  it('keeps the current list when a refresh fails', async () => {
    await renderRoot();

    vi.mocked(fetchEvents).mockRejectedValue(new Error('Network Error'));
    await advance(AUTO_REFRESH_INTERVAL_MS);

    expect(screen.getAllByText('最初のイベント').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Network Error/)).not.toBeInTheDocument();
  });

  it('shows a new event even when only the groups request fails', async () => {
    await renderRoot();

    vi.mocked(fetchEvents).mockResolvedValue({ events: [FIRST, ADDED], lastModified: null });
    vi.mocked(fetchGroups).mockRejectedValue(new Error('Network Error'));
    await advance(AUTO_REFRESH_INTERVAL_MS);

    expect(screen.getAllByText('追加されたイベント').length).toBeGreaterThan(0);

    // コミュニティ情報は、次の定期更新を待たず1分後に取り直す。
    vi.mocked(fetchGroups).mockClear().mockResolvedValue([]);
    await advance(60000);
    expect(fetchGroups).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('追加されたイベント').length).toBeGreaterThan(0);
  });

  it('recovers from an initial failure on the next refresh', async () => {
    vi.mocked(fetchEvents).mockRejectedValue(new Error('Network Error'));
    await renderRoot();
    expect(screen.queryByText('最初のイベント')).not.toBeInTheDocument();

    vi.mocked(fetchEvents).mockResolvedValue({ events: [FIRST], lastModified: null });
    await advance(AUTO_REFRESH_INTERVAL_MS);

    expect(screen.getAllByText('最初のイベント').length).toBeGreaterThan(0);
  });
});

describe('Root slides link', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T12:00:00+09:00'));
    vi.mocked(fetchEvents).mockReset().mockResolvedValue({ events: [FIRST], lastModified: null });
    vi.mocked(fetchUpcomingEvents).mockReset().mockResolvedValue({ events: [FIRST], lastModified: null });
    vi.mocked(fetchGroups).mockReset().mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens the slides in a new tab from the upcoming events heading', async () => {
    await renderRoot();
    // PC 幅だけに出すボタン。jsdom はメディアクエリを解釈せず隠れたままで、
    // 隠れた要素は読み上げ名が空になるため、aria-label で探す。
    const link = document.querySelector('a[aria-label="スライドで投影"]');
    expect(link).toHaveAttribute('href', '/slides');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('carries the current filter over to the slides', async () => {
    renderWithChakra(<MemoryRouter initialEntries={['/?keyword=Python&area=kofu']}><Root /></MemoryRouter>);
    await advance(1000);
    expect(document.querySelector('a[aria-label="この条件でスライドで投影"]')).toHaveAttribute('href', '/slides?keyword=Python');
  });

  it('links to the slides from the footer', async () => {
    await renderRoot();
    expect(screen.getByRole('link', { name: 'スライドモード' })).toHaveAttribute('href', '/slides');
  });
});

describe('Root links to the yearly archive', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T12:00:00+09:00'));
    vi.mocked(fetchEvents).mockReset().mockResolvedValue({ events: [FIRST], lastModified: null });
    vi.mocked(fetchUpcomingEvents).mockReset().mockResolvedValue({ events: [FIRST], lastModified: null });
    vi.mocked(fetchGroups).mockReset().mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('carries the current filter over to the archive links under the past events and in the calendar', async () => {
    renderWithChakra(<MemoryRouter initialEntries={['/?keyword=Python&area=kofu']}><Root /></MemoryRouter>);
    await advance(1000);
    // 過去欄の下と、PC のカレンダー(読み込んだ最初の月)の 2 か所に出る
    const archiveLinks = screen.getAllByRole('link', { name: 'これより前は 2026年のアーカイブへ' });
    expect(archiveLinks).toHaveLength(2);
    for (const link of archiveLinks) {
      expect(link).toHaveAttribute('href', '/events/2026?keyword=Python');
    }
  });

  it('points to the year of the oldest past event, even right after the new year', async () => {
    const lastDecember = makeEvent({ uid: 'dec', title: '年末のイベント', started_at: '2025-12-20T10:00:00+09:00', ended_at: '2025-12-20T12:00:00+09:00' });
    vi.mocked(fetchEvents).mockResolvedValue({ events: [lastDecember, FIRST], lastModified: null });
    await renderRoot();
    // カレンダーは今月(2026年1月)を表示していて最初の月ではないため、出るのは過去欄の下の 1 つだけ
    expect(screen.getByRole('link', { name: 'これより前は 2025年のアーカイブへ' })).toHaveAttribute('href', '/events/2025');
  });

  it('does not carry the filter over to the site navigation link', async () => {
    renderWithChakra(<MemoryRouter initialEntries={['/?group=shingenpy']}><Root /></MemoryRouter>);
    await advance(1000);
    // ヘッダーとスマホ幅だけに出すナビの「アーカイブ」。jsdom では隠れて読み上げ名が空になるため、文字から探す
    const navLinks = screen.getAllByText('アーカイブ').map((el) => el.closest('a'));
    expect(navLinks.length).toBeGreaterThan(0);
    for (const link of navLinks) {
      expect(link).toHaveAttribute('href', '/events/2026');
    }
    // 過去欄の下と、PC のカレンダー(読み込んだ最初の月)の 2 か所に出る
    const archiveLinks = screen.getAllByRole('link', { name: 'これより前は 2026年のアーカイブへ' });
    expect(archiveLinks).toHaveLength(2);
    for (const link of archiveLinks) {
      expect(link).toHaveAttribute('href', '/events/2026?group=shingenpy');
    }
  });
});

describe('Root starred-only filter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T12:00:00+09:00'));
    vi.mocked(fetchEvents).mockReset().mockResolvedValue({ events: [FIRST, ADDED], lastModified: null });
    vi.mocked(fetchUpcomingEvents).mockReset().mockResolvedValue({ events: [FIRST, ADDED], lastModified: null });
    vi.mocked(fetchGroups).mockReset().mockResolvedValue([]);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
  });

  afterEach(() => {
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.useRealTimers();
  });

  it('hides the switch while nothing is starred', async () => {
    await renderRoot();
    expect(screen.queryByRole('button', { name: /星を付けたイベントだけ表示/ })).not.toBeInTheDocument();
  });

  it('turns the switch on from the heading', async () => {
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    await renderRoot();

    const toggle = screen.getByRole('button', { name: '星を付けたイベントだけ表示(1件)' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    await advance(100);

    expect(screen.getByRole('button', { name: '星を付けたイベントだけの表示をやめる(1件)' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('lists only the starred events while the switch is on', async () => {
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    // 切り替えた直後は一覧の退場アニメーションが jsdom では終わらないため、URL から開いて確かめる
    renderWithChakra(<MemoryRouter initialEntries={['/?marked=1']}><Root /></MemoryRouter>);
    await advance(1000);

    const main = screen.getByRole('main');
    expect(within(main).getAllByText('最初のイベント').length).toBeGreaterThan(0);
    expect(within(main).queryByText('追加されたイベント')).not.toBeInTheDocument();
  });

  it('keeps a card that is unstarred while filtering, until the filter is turned off', async () => {
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    renderWithChakra(<MemoryRouter initialEntries={['/?marked=1']}><Root /></MemoryRouter>);
    await advance(1000);

    act(() => {
      updateMarkedEventsData((data) => unmarkEvent(data, 'first'));
    });
    expect(screen.getAllByText('最初のイベント').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: '星を付けたイベントだけの表示をやめる' }));
    await advance(100);
    // 星付きが無くなったので、解除するとスイッチも消える
    expect(screen.queryByRole('button', { name: /星を付けたイベントだけ/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('追加されたイベント').length).toBeGreaterThan(0);
  });

  it('clears both filters when the two badges are cleared one right after the other', async () => {
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    renderWithChakra(<MemoryRouter initialEntries={['/?keyword=React&marked=1']}><Root /></MemoryRouter>);
    await advance(1000);

    // バッジは押してから少し後に解除する。その間にもう1つを押す
    const aside = screen.getByRole('complementary', { name: '補助情報' });
    fireEvent.click(within(aside).getByRole('button', { name: '絞り込みを解除' }));
    fireEvent.click(within(aside).getByRole('button', { name: '星付きの絞り込みを解除' }));
    await advance(1000);

    expect(screen.queryByRole('button', { name: '絞り込みを解除' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '星付きの絞り込みを解除' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^星を付けたイベントだけ表示/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the starred-only filter off when the switch is pressed right after the badge is cleared', async () => {
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    renderWithChakra(<MemoryRouter initialEntries={['/?marked=1']}><Root /></MemoryRouter>);
    await advance(1000);

    // バッジの×は少し後に動く。その間に見出しのスイッチで外しても、×がまた付け直さない
    const aside = screen.getByRole('complementary', { name: '補助情報' });
    fireEvent.click(within(aside).getByRole('button', { name: '星付きの絞り込みを解除' }));
    fireEvent.click(screen.getByRole('button', { name: /^星を付けたイベントだけの表示をやめる/ }));
    await advance(1000);

    expect(screen.getByRole('button', { name: /^星を付けたイベントだけ表示/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the picked keyword in the choices even when no starred event has it', async () => {
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    renderWithChakra(<MemoryRouter initialEntries={['/?keyword=Python&marked=1']}><Root /></MemoryRouter>);
    await advance(1000);

    fireEvent.click(screen.getByRole('button', { name: '絞り込み' }));
    await advance(500);
    // 選択中と分かり、押して外せる
    fireEvent.click(screen.getByRole('button', { name: 'Python' }));
    await advance(500);
    expect(screen.queryByText(/で絞り込み中/)).not.toBeInTheDocument();
  });

  it('counts the menu entries among the starred events only', async () => {
    const python = makeEvent({ uid: 'py', title: 'Python の会', keywords: ['Python'], started_at: '2026-01-22T10:00:00+09:00', ended_at: '2026-01-22T12:00:00+09:00' });
    vi.mocked(fetchEvents).mockResolvedValue({ events: [FIRST, ADDED, python], lastModified: null });
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    renderWithChakra(<MemoryRouter initialEntries={['/?marked=1']}><Root /></MemoryRouter>);
    await advance(1000);

    // スマホ幅の「絞り込み」の引き出しで、キーワードの候補を見る
    fireEvent.click(screen.getByRole('button', { name: '絞り込み' }));
    await advance(500);
    expect(screen.queryByRole('button', { name: 'Python' })).not.toBeInTheDocument();
  });

  it('counts the menu entries among all events without the starred-only filter', async () => {
    const python = makeEvent({ uid: 'py', title: 'Python の会', keywords: ['Python'], started_at: '2026-01-22T10:00:00+09:00', ended_at: '2026-01-22T12:00:00+09:00' });
    vi.mocked(fetchEvents).mockResolvedValue({ events: [FIRST, ADDED, python], lastModified: null });
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    await renderRoot();

    fireEvent.click(screen.getByRole('button', { name: '絞り込み' }));
    await advance(500);
    expect(screen.getByRole('button', { name: 'Python' })).toBeInTheDocument();
  });

  it('stacks on top of the keyword filter and carries both over to the archive', async () => {
    updateMarkedEventsData((data) => markEvent(data, 'first', new Date()));
    renderWithChakra(<MemoryRouter initialEntries={['/?keyword=Python&area=kofu&marked=1']}><Root /></MemoryRouter>);
    await advance(1000);

    for (const link of screen.getAllByRole('link', { name: 'これより前は 2026年のアーカイブへ' })) {
      expect(link).toHaveAttribute('href', '/events/2026?keyword=Python&marked=1');
    }
  });
});
