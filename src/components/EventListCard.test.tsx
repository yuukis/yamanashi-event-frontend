import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import { makeEvent } from '../test/fixtures';
import { EventListCard, EventListRow } from './EventListCard';
import { useEventSummarizerSupport } from './useEventSummarizerSupport';
import { updateMarkedEventsData } from '../utils/markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA } from '../utils/markedEvents';
import { updateTrackingData } from '../utils/newEventTrackingStore';
import type { NewEventTrackingData } from '../utils/newEventTracking';
import { buildEventShareUrl, buildXShareUrl } from '../utils/share';
import { getEventAnchorId } from '../utils/eventAnchors';
import { EVENT_CARD_HIGHLIGHT_EVENT } from '../utils/hashScroll';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));

// 要約が使えるか(PC 幅かつブラウザに要約 API があるか)の判定だけ差し替える
vi.mock('./useEventSummarizerSupport', () => ({
  useEventSummarizerSupport: vi.fn(),
}));

const SUMMARY_MENU_ITEM = 'どんなイベント？（AIで要約）';

const pastEvent = makeEvent({
  title: '甲府もくもく会 #1',
  started_at: '2026-01-05T19:00:00+09:00',
  ended_at: '2026-01-05T21:00:00+09:00',
});

async function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
  return screen.findByRole('menu');
}

describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s の AI要約', (_name, Component) => {
  beforeEach(() => {
    mockMatchMedia(true);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReset();
  });

  it('要約が使える環境では、メニューから要約の欄を開ける', async () => {
    vi.mocked(useEventSummarizerSupport).mockReturnValue(true);
    renderWithChakra(<Component event={pastEvent} enableSummarizer />);

    expect(useEventSummarizerSupport).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('region', { name: 'AIによる要約' })).not.toBeInTheDocument();

    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: SUMMARY_MENU_ITEM }));

    expect(await screen.findByRole('region', { name: 'AIによる要約' })).toBeInTheDocument();
  });

  it('要約が使えない環境では、メニューに要約の項目を出さない', async () => {
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
    renderWithChakra(<Component event={pastEvent} enableSummarizer />);

    await openMenu();
    expect(screen.queryByRole('menuitem', { name: SUMMARY_MENU_ITEM })).not.toBeInTheDocument();
  });
});

describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s のリンク先が無いイベント', (_name, Component) => {
  const noLinkEvent = makeEvent({ ...pastEvent, event_url: '' });

  beforeEach(() => {
    mockMatchMedia(true);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  it('タイトルをリンクにせず、メニューにも「情報提供元のページを開く」を出さない', async () => {
    renderWithChakra(<Component event={noLinkEvent} />);

    expect(screen.getByText(noLinkEvent.title)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: noLinkEvent.title })).not.toBeInTheDocument();

    await openMenu();
    expect(screen.queryByRole('menuitem', { name: '情報提供元のページを開く' })).not.toBeInTheDocument();
  });
});

describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s のコミュニティ名', (_name, Component) => {
  const event = makeEvent({
    title: 'よっちゃばれっkintone無尽！Vol.6',
    group_name: 'kintone Café 山梨',
    address: '山梨県甲府市丸の内1-1-1',
    place: '株式会社サンプル',
    started_at: '2026-01-05T19:00:00+09:00',
    ended_at: '2026-01-05T21:00:00+09:00',
  });

  beforeEach(() => {
    mockMatchMedia(true);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  it('場所の後ろにコミュニティ名を出す', () => {
    renderWithChakra(<Component event={event} />);
    // 会場名の続きに見えないよう、「·」ではつながない
    expect(screen.getByText('kintone Café 山梨')).toBeInTheDocument();
    expect(screen.queryByText(/· kintone Café 山梨/)).not.toBeInTheDocument();
  });

  it('showGroupName が false のときはコミュニティ名を出さない', () => {
    renderWithChakra(<Component event={event} showGroupName={false} />);
    expect(screen.queryByText(/kintone Café 山梨/)).not.toBeInTheDocument();
  });

  it('場所がなくてもコミュニティ名は出す', () => {
    renderWithChakra(<Component event={{ ...event, address: undefined, place: undefined }} />);
    expect(screen.getByText('kintone Café 山梨')).toBeInTheDocument();
  });
});

describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s の場所', (_name, Component) => {
  beforeEach(() => {
    mockMatchMedia(true);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  it.each([
    ['県内は市町村名を添える', '山梨県甲府市丸の内1-1-1', '株式会社サンプル', '甲府市 · 株式会社サンプル'],
    ['県外は都道府県名を添える', '〒130-0013 東京都墨田区錦糸4-17-1', 'SUMIDA INNOVATION CORE', '東京都 · SUMIDA INNOVATION CORE'],
    ['県外で会場名がなければ住所だけを出す', '東京都墨田区錦糸4-17-1', undefined, '東京都墨田区錦糸4-17-1'],
  ])('%s', (_case, address, place, expected) => {
    renderWithChakra(<Component event={{ ...pastEvent, address, place }} />);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});

// 星の吹き出しや「…」メニューをカードの中に描くと、カードの重なり順(zIndex)や
// 一覧の枠(overflow: hidden)に閉じ込められ、次のカードに隠れたり枠の外で切れたりする。
// 見え方そのものは jsdom では確かめられないため、カードの外(body 直下の Portal)に
// 描かれていることを確かめて、うっかりカードの中に戻すのを防ぐ。
describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s の吹き出し・メニューの描画先', (_name, Component) => {
  beforeEach(() => {
    mockMatchMedia(true);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  function expectOutsideCard(container: HTMLElement, popup: HTMLElement) {
    const card = container.querySelector('article[data-event-card]') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card).not.toContainElement(popup);
    expect(popup.closest('.chakra-portal')).not.toBeNull();
  }

  it('星を押したときの吹き出しはカードの外に描く', async () => {
    const { container } = renderWithChakra(<Component event={pastEvent} />);

    fireEvent.click(screen.getByRole('button', { pressed: false }));

    expectOutsideCard(container, await screen.findByRole('dialog'));
  });

  it('「…」のメニューはカードの外に描く', async () => {
    const { container } = renderWithChakra(<Component event={pastEvent} />);

    expectOutsideCard(container, await openMenu());
  });
});

// 以下は、旧カード(EventBody)のテストから、今のカードと1行表示にも共通する動き
// (useEventBodyData・メニュー・EventActionsDrawer を通るもの)を移したもの。
const EMPTY_TRACKING_DATA: NewEventTrackingData = { version: 1, records: {}, dismissedUids: [], acknowledgedDotUids: [] };

describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s の共通の動き', (_name, Component) => {
  beforeEach(() => {
    updateTrackingData(() => EMPTY_TRACKING_DATA);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  describe('バッジ', () => {
    beforeEach(() => mockMatchMedia(true));

    it('開催中のイベントに「開催中」を出す', () => {
      renderWithChakra(<Component event={makeEvent({ started_at: '2026-01-10T11:00:00+09:00', ended_at: '2026-01-10T13:00:00+09:00' })} />);
      expect(screen.getByText('開催中')).toBeInTheDocument();
    });

    it('今日このあと始まるイベントに「本日開催」を出す', () => {
      renderWithChakra(<Component event={makeEvent({ started_at: '2026-01-10T18:00:00+09:00', ended_at: '2026-01-10T20:00:00+09:00' })} />);
      expect(screen.getByText('本日開催')).toBeInTheDocument();
    });

    it('終わったイベントには開催状況のバッジを出さない', () => {
      renderWithChakra(<Component event={pastEvent} />);
      expect(screen.queryByText('開催中')).not.toBeInTheDocument();
      expect(screen.queryByText('本日開催')).not.toBeInTheDocument();
    });

    it('新しく見つかった、まだ始まっていないイベントに「NEW」を出す', () => {
      updateTrackingData(() => ({ ...EMPTY_TRACKING_DATA, records: { 'event-1': { firstSeenAt: FIXED_NOW.toISOString() } } }));
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1', started_at: '2026-01-15T10:00:00+09:00', ended_at: '2026-01-15T12:00:00+09:00', updated_at: '2026-01-09T00:00:00+09:00' })} />);
      expect(screen.getByText('NEW')).toBeInTheDocument();
    });

    it('初めて見つかった記録がないイベントには「NEW」を出さない', () => {
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1', started_at: '2026-01-15T10:00:00+09:00', ended_at: '2026-01-15T12:00:00+09:00' })} />);
      expect(screen.queryByText('NEW')).not.toBeInTheDocument();
    });

    it('アーカイブから取ったイベントに「アーカイブ」を出す', () => {
      renderWithChakra(<Component event={makeEvent({ source: 'archive' })} />);
      expect(screen.getByText('アーカイブ')).toBeInTheDocument();
    });

    it('コミュニティにアーカイブ元があっても、通常のイベントには「アーカイブ」を出さない', () => {
      renderWithChakra(<Component event={makeEvent({ source: 'connpass', archive_source: 'connpass', archive_url: 'https://example.com/archive' })} />);
      expect(screen.queryByText('アーカイブ')).not.toBeInTheDocument();
    });
  });

  describe('アンカーと強調表示', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('日付のアンカーとは別に、イベントごとのアンカーを置く', () => {
      mockMatchMedia(true);
      const { container } = renderWithChakra(<Component event={makeEvent({ uid: 'my-uid' })} />);
      expect(container.querySelector(`#${getEventAnchorId('my-uid')}`)).not.toBeNull();
    });

    it('共有リンクで開かれたときの合図でカードを強調し、少しあとに戻す', () => {
      vi.useFakeTimers();
      mockMatchMedia(true);
      const { container } = renderWithChakra(<Component event={makeEvent({ uid: 'my-uid' })} />);

      const card = container.querySelector('[data-event-card]') as HTMLElement;
      expect(card.className).not.toMatch(/event-card-highlight/);
      act(() => {
        card.dispatchEvent(new CustomEvent(EVENT_CARD_HIGHLIGHT_EVENT));
      });
      expect(card.className).toMatch(/event-card-highlight/);
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(card.className).not.toMatch(/event-card-highlight/);
    });
  });

  describe('コミュニティのページへの導線', () => {
    const logoEvent = { group_key: 'aibase', group_name: 'AI BASE', group_image_url: 'https://example.com/logo.png' };
    // 1行表示のロゴは「スマホでは隠す」指定で、jsdom はメディアクエリを解釈せず隠れたものと
    // みなすため、role ではなく aria-label で探す
    const findLogoLink = (container: HTMLElement) => container.querySelector('a[aria-label="AI BASEのページを見る"]');

    it('ロゴをコミュニティのページへのリンクにする(ロゴの画像は飾りとして扱う)', () => {
      mockMatchMedia(true);
      const { container } = renderWithChakra(<Component event={makeEvent({ ...logoEvent, is_registered_group: true })} />);

      expect(findLogoLink(container)).toHaveAttribute('href', '/groups/aibase');
      expect(container.querySelector('img[src="https://example.com/logo.png"]')).toHaveAttribute('alt', '');
    });

    it('is_registered_group が未設定なら、これまでどおりサイト内のページがあるものとして扱う', () => {
      mockMatchMedia(true);
      const { container } = renderWithChakra(<Component event={makeEvent(logoEvent)} />);
      expect(findLogoLink(container)).toHaveAttribute('href', '/groups/aibase');
    });

    it('サイト内にページのないコミュニティでは、ロゴをリンクにしない', () => {
      mockMatchMedia(true);
      const { container } = renderWithChakra(<Component event={makeEvent({ ...logoEvent, is_registered_group: false })} />);
      expect(findLogoLink(container)).toBeNull();
      expect(container.querySelector('img[src="https://example.com/logo.png"]')).not.toBeNull();
    });

    it('PC のメニューの「コミュニティページを見る」でコミュニティのページを開く', async () => {
      mockMatchMedia(true);
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      renderWithChakra(<Component event={makeEvent({ group_key: 'aibase', group_name: 'AI BASE', is_registered_group: true })} />);

      await openMenu();
      fireEvent.click(screen.getByRole('menuitem', { name: 'コミュニティページを見る' }));

      expect(windowOpenSpy).toHaveBeenCalledWith('/groups/aibase', '_self');
      windowOpenSpy.mockRestore();
    });

    it.each([
      ['group_key がない', { group_key: null }],
      ['サイト内にページがない', { group_key: 'unlisted-group', group_name: 'AI BASE', group_url: 'https://ai-base.connpass.com/', is_registered_group: false }],
    ])('%s ときは、PC のメニューに「コミュニティページを見る」を出さない', async (_label, overrides) => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={makeEvent(overrides)} />);

      await openMenu();
      expect(screen.queryByRole('menuitem', { name: 'コミュニティページを見る' })).not.toBeInTheDocument();
    });

    it('スマホのメニューの「コミュニティページを見る」でコミュニティのページを開く', () => {
      mockMatchMedia(false);
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      renderWithChakra(<Component event={makeEvent({ group_key: 'aibase', group_name: 'AI BASE', is_registered_group: true })} />);

      fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
      fireEvent.click(screen.getByRole('button', { name: 'コミュニティページを見る' }));

      expect(windowOpenSpy).toHaveBeenCalledWith('/groups/aibase', '_self');
      windowOpenSpy.mockRestore();
    });

    it.each([
      ['group_key がない', { group_key: null }],
      ['サイト内にページがない', { group_key: 'unlisted-group', group_name: 'AI BASE', group_url: 'https://ai-base.connpass.com/', is_registered_group: false }],
    ])('%s ときは、スマホのメニューに「コミュニティページを見る」を出さない', (_label, overrides) => {
      mockMatchMedia(false);
      renderWithChakra(<Component event={makeEvent(overrides)} />);

      fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
      expect(screen.queryByRole('button', { name: 'コミュニティページを見る' })).not.toBeInTheDocument();
    });
  });

  describe('長押し', () => {
    const touchAt = (clientX: number) => ({ touches: [{ clientX, clientY: 10 }] });
    const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('タブレットでは「…」と同じメニューを開き、離してもリンクを開かず、メニューも閉じない', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={pastEvent} />);
      const link = screen.getByRole('link', { name: pastEvent.title });

      fireEvent.touchStart(link, touchAt(10));
      expect(fireEvent.contextMenu(link)).toBe(false);
      wait(700);
      expect(screen.getByRole('button', { name: 'イベントのメニュー' })).toHaveAttribute('aria-expanded', 'true');
      // preventDefault されると false が返る(続くクリックが起きない)
      expect(fireEvent.touchEnd(link)).toBe(false);
      wait(700);
      expect(screen.getByRole('button', { name: 'イベントのメニュー', hidden: true })).toHaveAttribute('aria-expanded', 'true');
      // 偽のタイマーでは表示のアニメーションが進まないため、role ではなく文言で探す
      expect(screen.getByText('情報提供元のページを開く')).toBeInTheDocument();
    });

    it('タブレットの短いタップはリンクに任せ、指を動かしたときもメニューを開かない', () => {
      mockMatchMedia(true);
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      renderWithChakra(<Component event={pastEvent} />);
      const link = screen.getByRole('link', { name: pastEvent.title });

      fireEvent.touchStart(link, touchAt(10));
      wait(100);
      expect(fireEvent.touchEnd(link)).toBe(true);
      fireEvent.touchStart(link, touchAt(10));
      fireEvent.touchMove(link, touchAt(40));
      wait(700);
      fireEvent.touchEnd(link);

      expect(windowOpenSpy).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'イベントのメニュー' })).toHaveAttribute('aria-expanded', 'false');
      windowOpenSpy.mockRestore();
    });

    const menuButton = () => screen.getByRole('button', { name: 'イベントのメニュー', hidden: true });

    it('2本指で触れて離したあとに、メニューを開かない', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={pastEvent} />);
      const link = screen.getByRole('link', { name: pastEvent.title });
      const [a, b] = [{ clientX: 10, clientY: 10 }, { clientX: 60, clientY: 10 }];

      fireEvent.touchStart(link, { touches: [a] });
      fireEvent.touchStart(link, { touches: [a, b] });
      wait(100);
      fireEvent.touchEnd(link, { touches: [a] });
      fireEvent.touchEnd(link, { touches: [] });
      wait(1000);
      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');

      // 次のタップは普通にリンクとして働く
      fireEvent.touchStart(link, touchAt(10));
      wait(100);
      expect(fireEvent.touchEnd(link)).toBe(true);
    });

    it('スクロール直後に触れ続けても、ブラウザのリンクのメニューを出さない', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={pastEvent} />);
      const link = screen.getByRole('link', { name: pastEvent.title });
      const scrollYSpy = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(100);

      fireEvent.scroll(window);
      fireEvent.touchStart(link, touchAt(10));
      expect(fireEvent.contextMenu(link)).toBe(false);
      fireEvent.touchEnd(link);
      expect(fireEvent.contextMenu(link)).toBe(true);
      scrollYSpy.mockRestore();
    });

    it('前にメニューの外側でスクロールしていても、長押しの指を離したときに閉じない', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={pastEvent} />);
      const link = screen.getByRole('link', { name: pastEvent.title });

      fireEvent.click(menuButton());
      wait(500);
      expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
      fireEvent.touchStart(document.body, touchAt(10));
      fireEvent.touchCancel(document.body);
      fireEvent.click(menuButton());
      wait(500);
      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');

      fireEvent.touchStart(link, touchAt(10));
      wait(700);
      fireEvent.touchEnd(link);
      wait(500);
      expect(menuButton()).toHaveAttribute('aria-expanded', 'true');

      // そのあとの外側のタップでは閉じる
      fireEvent.touchStart(document.body, touchAt(10));
      fireEvent.touchEnd(document.body);
      wait(500);
      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    });

    it('画面を回転して戻したときに、メニューを勝手に開かない', () => {
      let isWide = true;
      const listeners = new Set<(e: { matches: boolean }) => void>();
      const original = window.matchMedia;
      window.matchMedia = ((media: string) => ({
        media,
        get matches() { return isWide; },
        addListener: (fn: never) => listeners.add(fn),
        removeListener: (fn: never) => listeners.delete(fn),
        addEventListener: (_type: string, fn: never) => listeners.add(fn),
        removeEventListener: (_type: string, fn: never) => listeners.delete(fn),
      })) as unknown as typeof window.matchMedia;
      const rotate = (wide: boolean) => act(() => {
        isWide = wide;
        [...listeners].forEach((fn) => fn({ matches: wide, media: '(min-width: 768px)' } as never));
      });

      try {
        renderWithChakra(<Component event={pastEvent} />);
        fireEvent.click(menuButton());
        expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
        rotate(false);
        expect(menuButton()).not.toHaveAttribute('aria-expanded');
        rotate(true);
        expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
      } finally {
        window.matchMedia = original;
      }
    });

    it('AI要約の文章は、長押しで選択できるままにする', () => {
      mockMatchMedia(true);
      vi.mocked(useEventSummarizerSupport).mockReturnValue(true);
      renderWithChakra(<Component event={pastEvent} enableSummarizer />);
      fireEvent.click(menuButton());
      fireEvent.click(screen.getByText(SUMMARY_MENU_ITEM));

      // jsdom はメディアクエリを解釈しないため、指定の対象になる印と、出力された CSS を見る
      expect(screen.getByRole('region', { name: 'AIによる要約' })).toHaveAttribute('data-event-summary');
      const css = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText).join('\n');
      expect(css).toMatch(/\[data-event-summary\]\s*\{[^}]*user-select:\s*text/);
    });

    it('マウスの右クリックではブラウザのメニューを出す', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={pastEvent} />);
      expect(fireEvent.contextMenu(screen.getByRole('link', { name: pastEvent.title }))).toBe(true);
    });

    it('スマホでは下から出るメニューを開く', () => {
      mockMatchMedia(false);
      renderWithChakra(<Component event={pastEvent} />);

      fireEvent.touchStart(screen.getByText(pastEvent.title), touchAt(10));
      wait(700);
      expect(screen.getByRole('button', { name: 'キャンセル' })).toBeInTheDocument();
    });
  });

  describe('PC のメニュー', () => {
    beforeEach(() => mockMatchMedia(true));

    it('アーカイブのイベントでは「アーカイブ元を開く」を出す', async () => {
      renderWithChakra(<Component event={makeEvent({ source: 'archive', archive_source: 'connpass', archive_url: 'https://example.com/archive' })} />);
      await openMenu();
      expect(screen.getByRole('menuitem', { name: 'アーカイブ元を開く' })).toBeInTheDocument();
    });

    it('通常のイベントでは、コミュニティにアーカイブ元があっても「アーカイブ元を開く」を出さない', async () => {
      renderWithChakra(<Component event={makeEvent({ source: 'connpass', archive_source: 'connpass', archive_url: 'https://example.com/archive' })} />);
      await openMenu();
      expect(screen.queryByRole('menuitem', { name: 'アーカイブ元を開く' })).not.toBeInTheDocument();
    });

    it('終わったイベントでは、開催日に絞った X の検索を開く', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      renderWithChakra(<Component event={pastEvent} />);

      await openMenu();
      fireEvent.click(screen.getByRole('menuitem', { name: 'イベント当日の X(Twitter) 投稿を検索' }));

      const since_time = Math.floor(new Date('2026-01-05T00:00:00+09:00').getTime() / 1000);
      const until_time = Math.floor(new Date('2026-01-05T23:59:59+09:00').getTime() / 1000);
      const expected_query = encodeURIComponent(`since_time:${since_time} until_time:${until_time} "甲府もくもく会 #1"`);
      expect(windowOpenSpy).toHaveBeenCalledWith(`https://x.com/search?q=${expected_query}&f=live`);
      windowOpenSpy.mockRestore();
    });

    it('まだ終わっていないイベントでは、日付で絞らない X の検索を開く', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      renderWithChakra(<Component event={makeEvent({ title: '甲府もくもく会 #1', started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00' })} />);

      await openMenu();
      expect(screen.queryByRole('menuitem', { name: 'イベント当日の X(Twitter) 投稿を検索' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('menuitem', { name: 'イベントに関する X(Twitter) 投稿を検索' }));

      expect(windowOpenSpy).toHaveBeenCalledWith(`https://x.com/search?q=${encodeURIComponent('"甲府もくもく会 #1"')}&f=live`);
      windowOpenSpy.mockRestore();
    });

    it('「X(Twitter)でシェア」でイベントのリンクを付けた投稿画面を開く', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      const event = makeEvent({ uid: 'event-1', title: '甲府もくもく会 #1', hash_tag: 'kofu' });
      renderWithChakra(<Component event={event} />);

      await openMenu();
      fireEvent.click(screen.getByRole('menuitem', { name: 'X(Twitter)でシェア' }));

      expect(windowOpenSpy).toHaveBeenCalledWith(buildXShareUrl({ title: event.title, url: buildEventShareUrl(event.uid), hashTag: event.hash_tag }));
      windowOpenSpy.mockRestore();
    });

    it('「リンクをコピー」でイベントのリンクだけをコピーし、確認のトーストを出す', async () => {
      const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      const event = makeEvent({ uid: 'event-1', title: '甲府もくもく会 #1', hash_tag: 'kofu' });
      renderWithChakra(<Component event={event} />);

      await openMenu();
      fireEvent.click(screen.getByRole('menuitem', { name: 'リンクをコピー' }));

      expect(writeTextSpy).toHaveBeenCalledWith(buildEventShareUrl(event.uid));
      await screen.findByText('リンクをコピーしました');
      writeTextSpy.mockRestore();
    });

    it('クリップボードが使えないときは、例外にせずエラーのトーストを出す', async () => {
      const originalClipboard = navigator.clipboard;
      Reflect.deleteProperty(navigator, 'clipboard');
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1' })} />);

      await openMenu();
      expect(() => fireEvent.click(screen.getByRole('menuitem', { name: 'リンクをコピー' }))).not.toThrow();
      await screen.findByText('コピーに失敗しました');
      Object.defineProperty(navigator, 'clipboard', { value: originalClipboard, configurable: true });
    });
  });

  describe('スマホのメニュー(下から出るメニュー)', () => {
    beforeEach(() => mockMatchMedia(false));
    afterEach(() => {
      Reflect.deleteProperty(navigator, 'share');
    });

    it('「友達を誘う」で端末の共有機能を呼び、メニューを閉じる', async () => {
      const shareSpy = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'share', { value: shareSpy, configurable: true });
      const event = makeEvent({ uid: 'event-1', title: '甲府もくもく会 #1', hash_tag: 'kofu' });
      renderWithChakra(<Component event={event} />);

      fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
      fireEvent.click(screen.getByRole('button', { name: '友達を誘う' }));

      await waitFor(() => expect(shareSpy).toHaveBeenCalledWith({ title: event.title, text: '甲府もくもく会 #1 #kofu', url: buildEventShareUrl(event.uid) }));
      await waitFor(() => expect(screen.queryByRole('button', { name: 'キャンセル' })).not.toBeInTheDocument());
    });

    it('ハッシュタグがないときは、共有する文をタイトルだけにする', async () => {
      const shareSpy = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'share', { value: shareSpy, configurable: true });
      const event = makeEvent({ uid: 'event-1', title: '甲府もくもく会 #1', hash_tag: null });
      renderWithChakra(<Component event={event} />);

      fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
      fireEvent.click(screen.getByRole('button', { name: '友達を誘う' }));

      await waitFor(() => expect(shareSpy).toHaveBeenCalledWith({ title: event.title, text: event.title, url: buildEventShareUrl(event.uid) }));
    });

    it('端末の共有機能がないときは「友達を誘う」を出さない', () => {
      expect(navigator.share).toBeUndefined();
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1' })} />);

      fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
      expect(screen.queryByRole('button', { name: '友達を誘う' })).not.toBeInTheDocument();
    });
  });

  describe('キーワード', () => {
    it('PC ではキーワードを押すと onKeywordClick を呼ぶ', () => {
      mockMatchMedia(true);
      const onKeywordClick = vi.fn();
      renderWithChakra(<Component event={makeEvent({ keywords: ['React', 'TypeScript'] })} selectedKeyword={null} onKeywordClick={onKeywordClick} />);

      const tag = screen.queryByRole('button', { name: 'React' });
      if (Component === EventListRow) {
        // 1行表示はキーワードを出さない
        expect(tag).not.toBeInTheDocument();
        return;
      }
      fireEvent.click(tag!);
      expect(onKeywordClick).toHaveBeenCalledWith('React');
    });

    it('スマホではキーワードを押せるようにしない', () => {
      mockMatchMedia(false);
      renderWithChakra(<Component event={makeEvent({ keywords: ['React'] })} selectedKeyword={null} onKeywordClick={vi.fn()} />);
      expect(screen.queryByRole('button', { name: 'React' })).not.toBeInTheDocument();
    });
  });

  describe('星(行きたい・気になる)', () => {
    afterEach(() => {
      Reflect.deleteProperty(navigator, 'share');
    });

    it('PC で星を押すと印を付け、シェアへの導線のある吹き出しを開く', async () => {
      mockMatchMedia(true);
      Object.defineProperty(navigator, 'share', { value: vi.fn().mockResolvedValue(undefined), configurable: true });
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1' })} />);

      fireEvent.click(screen.getByRole('button', { name: '行きたいに追加' }));

      expect(screen.getByRole('button', { name: '行きたいから外す' })).toBeInTheDocument();
      const dialog = (await screen.findByText('行きたいに追加しました')).closest('[role="dialog"]') as HTMLElement;
      expect(within(dialog).getAllByRole('button').map((button) => button.textContent)).toEqual(['X(Twitter)でシェア', '友達を誘う']);
    });

    it('吹き出しの「X(Twitter)でシェア」で投稿画面を開く', async () => {
      mockMatchMedia(true);
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      const event = makeEvent({ uid: 'event-1', title: '甲府もくもく会 #1', hash_tag: 'kofu' });
      renderWithChakra(<Component event={event} />);

      fireEvent.click(screen.getByRole('button', { name: '行きたいに追加' }));
      const dialog = (await screen.findByText('行きたいに追加しました')).closest('[role="dialog"]') as HTMLElement;
      fireEvent.click(within(dialog).getByRole('button', { name: 'X(Twitter)でシェア' }));

      expect(windowOpenSpy).toHaveBeenCalledWith(buildXShareUrl({ title: event.title, url: buildEventShareUrl(event.uid), hashTag: event.hash_tag }));
      windowOpenSpy.mockRestore();
    });

    it('もう一度押すと印を外し、吹き出しは開き直さない', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1' })} />);

      fireEvent.click(screen.getByRole('button', { name: '行きたいに追加' }));
      fireEvent.click(screen.getByRole('button', { name: '行きたいから外す' }));

      expect(screen.getByRole('button', { name: '行きたいに追加' })).toBeInTheDocument();
      expect(screen.queryByText('行きたいに追加しました')).not.toBeInTheDocument();
    });

    it('スマホでは、トーストの「友達を誘う」から端末の共有機能を直接呼ぶ', async () => {
      mockMatchMedia(false);
      const shareSpy = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'share', { value: shareSpy, configurable: true });
      const event = makeEvent({ uid: 'event-1', title: '甲府もくもく会 #1', hash_tag: 'kofu' });
      renderWithChakra(<Component event={event} />);

      fireEvent.click(screen.getByRole('button', { name: '行きたいに追加' }));
      await screen.findByText('行きたいに追加しました');
      fireEvent.click(screen.getByRole('button', { name: '友達を誘う' }));

      await waitFor(() => expect(shareSpy).toHaveBeenCalledWith({ title: event.title, text: '甲府もくもく会 #1 #kofu', url: buildEventShareUrl(event.uid) }));
      expect(screen.queryByRole('button', { name: 'キャンセル' })).not.toBeInTheDocument();
    });

    it('スマホで端末の共有機能がないときは、トーストから下のメニューを開く', async () => {
      mockMatchMedia(false);
      expect(navigator.share).toBeUndefined();
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1' })} />);

      fireEvent.click(screen.getByRole('button', { name: '行きたいに追加' }));
      await screen.findByText('行きたいに追加しました');
      fireEvent.click(screen.getByRole('button', { name: '友達を誘う' }));

      expect(await screen.findByRole('button', { name: 'キャンセル' })).toBeInTheDocument();
    });

    it('スマホの下のメニューから印を付けても、メニューは閉じない', () => {
      mockMatchMedia(false);
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1' })} />);

      fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
      const drawer = screen.getByRole('button', { name: 'キャンセル' }).closest('[role="dialog"]') as HTMLElement;
      fireEvent.click(within(drawer).getByRole('button', { name: '行きたいに追加' }));

      expect(within(drawer).getByRole('button', { name: '行きたいから外す' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'キャンセル' })).toBeInTheDocument();
    });

    it('付けた印は、カードを描き直しても残る', () => {
      mockMatchMedia(true);
      const event = makeEvent({ uid: 'event-1' });
      const { unmount } = renderWithChakra(<Component event={event} />);
      fireEvent.click(screen.getByRole('button', { name: '行きたいに追加' }));
      unmount();

      renderWithChakra(<Component event={event} />);
      expect(screen.getByRole('button', { name: '行きたいから外す' })).toBeInTheDocument();
    });

    describe('終わったイベント', () => {
      const makePastEvent = () => makeEvent({ uid: 'event-1', started_at: '2026-01-01T18:00:00+09:00', ended_at: '2026-01-01T20:00:00+09:00' });

      it('星のボタンを「行きたいに追加」ではなく「気になる」にする', () => {
        mockMatchMedia(true);
        renderWithChakra(<Component event={makePastEvent()} />);
        expect(screen.getByRole('button', { name: '気になる' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: '行きたいに追加' })).not.toBeInTheDocument();
      });

      it('PC の吹き出しは「気になるに追加しました」とし、共有のボタンを「友達にシェア」にする', async () => {
        mockMatchMedia(true);
        Object.defineProperty(navigator, 'share', { value: vi.fn().mockResolvedValue(undefined), configurable: true });
        renderWithChakra(<Component event={makePastEvent()} />);

        fireEvent.click(screen.getByRole('button', { name: '気になる' }));

        expect(screen.getByRole('button', { name: '気になる解除' })).toBeInTheDocument();
        const dialog = (await screen.findByText('気になるに追加しました')).closest('[role="dialog"]') as HTMLElement;
        expect(screen.getByText('友達にシェアしてみませんか?')).toBeInTheDocument();
        expect(screen.queryByText('行きたいに追加しました')).not.toBeInTheDocument();
        expect(within(dialog).getByRole('button', { name: '友達にシェア' })).toBeInTheDocument();
        expect(within(dialog).queryByRole('button', { name: '友達を誘う' })).not.toBeInTheDocument();
      });

      it('スマホのトーストも「気になるに追加しました」とし、ボタンを「友達にシェア」にする', async () => {
        mockMatchMedia(false);
        renderWithChakra(<Component event={makePastEvent()} />);

        fireEvent.click(screen.getByRole('button', { name: '気になる' }));

        expect(screen.getByRole('button', { name: '気になる解除' })).toBeInTheDocument();
        await screen.findByText('気になるに追加しました');
        expect(screen.queryByText('行きたいに追加しました')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: '友達にシェア' })).toBeInTheDocument();
      });

      it('スマホの下のメニューでも、印のない終わったイベントは「気になる」にする', () => {
        mockMatchMedia(false);
        renderWithChakra(<Component event={makePastEvent()} />);

        fireEvent.click(screen.getByRole('button', { name: 'イベントのメニュー' }));
        const drawer = screen.getByRole('button', { name: 'キャンセル' }).closest('[role="dialog"]') as HTMLElement;
        expect(within(drawer).getByRole('button', { name: '気になる' })).toBeInTheDocument();
      });
    });
  });
});

// jsdom 31 からは CSS 変数が実際の色に置き換わって計算されるため、同じ変数を
// 当てた要素の色を読み取って、枠の影に impact.500 が使われているかを比べる。
function resolveCssColor(value: string): string {
  const probe = document.createElement('div');
  probe.style.color = value;
  document.body.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

describe('EventListCard の開催中の強調', () => {
  beforeEach(() => {
    mockMatchMedia(true);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  it.each([
    ['開催中', '2026-01-10T11:00:00+09:00', '2026-01-10T13:00:00+09:00', true],
    ['本日開催(開始前)', '2026-01-10T18:00:00+09:00', '2026-01-10T20:00:00+09:00', false],
    ['終了後', '2026-01-10T09:00:00+09:00', '2026-01-10T11:00:00+09:00', false],
  ])('%s', (_label, started_at, ended_at, isEmphasized) => {
    const { container } = renderWithChakra(<EventListCard event={makeEvent({ started_at, ended_at })} />);
    const ring = getComputedStyle(container.querySelector('[data-event-card]')!).boxShadow;
    const impact500 = resolveCssColor('var(--chakra-colors-impact-500)');
    expect(impact500).not.toBe('');
    expect(ring.includes(impact500)).toBe(isEmphasized);
    expect(screen.queryAllByTestId('card-ongoing-dot')).toHaveLength(isEmphasized ? 1 : 0);
  });
});
