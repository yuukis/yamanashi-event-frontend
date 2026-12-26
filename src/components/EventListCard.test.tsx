import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, act, within, cleanup } from '@testing-library/react';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import { makeEvent } from '../test/fixtures';
import { EventListCard, EventListRow } from './EventListCard';
import { useEventSummarizerSupport } from './useEventSummarizerSupport';
import { updateMarkedEventsData } from '../utils/markedEventsStore';
import { closeEventDetail, getOpenEventDetailUid } from '../utils/eventDetailStore';
import { fetchEventDescription } from '../utils/api';
import { EMPTY_MARKED_EVENTS_DATA } from '../utils/markedEvents';
import { updateTrackingData } from '../utils/newEventTrackingStore';
import type { NewEventTrackingData } from '../utils/newEventTracking';
import { buildEventShareUrl, buildXShareUrl } from '../utils/share';
import { getEventAnchorId } from '../utils/eventAnchors';
import { clearEventSummaries } from '../utils/eventSummaryStore';
import { EVENT_CARD_HIGHLIGHT_EVENT, EVENT_CARD_OPEN_EVENT } from '../utils/hashScroll';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));

// 要約が使えるか(PC 幅かつブラウザに要約 API があるか)の判定だけ差し替える
vi.mock('./useEventSummarizerSupport', () => ({
  useEventSummarizerSupport: vi.fn(),
}));

vi.mock('../utils/api', () => ({
  fetchEventDescription: vi.fn(),
}));

beforeEach(() => {
  clearEventSummaries();
  vi.mocked(fetchEventDescription).mockReset().mockResolvedValue('<p>説明の本文です。</p>');
});

// 開いているイベントと履歴はテストの間で共有されるため、毎回もとに戻す
afterEach(async () => {
  // 先に消しておかないと、閉じる処理の「戻る」が次のテストの途中で届く
  window.history.replaceState(null, '');
  // カードが消えたあとに少し遅れて閉じる処理が、次のテストに食い込まないよう待つ
  cleanup();
  await new Promise((resolve) => setTimeout(resolve));
  const uid = getOpenEventDetailUid();
  if (uid) {
    act(() => closeEventDetail(uid));
  }
});

const pastEvent = makeEvent({
  title: '甲府もくもく会 #1',
  started_at: '2026-01-05T19:00:00+09:00',
  ended_at: '2026-01-05T21:00:00+09:00',
});

async function openDetail(title: string) {
  fireEvent.click(screen.getByRole('button', { name: `${title} の詳細を見る` }));
  const panel = await screen.findByRole('dialog', { name: 'イベントの詳細' });
  // 説明文の取得が終わるのを待つ
  await waitFor(() => expect(fetchEventDescription).toHaveBeenCalled());
  await act(async () => {});
  return panel;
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

  it('要約が使える環境では、詳細パネルから要約の欄を開ける', async () => {
    vi.mocked(useEventSummarizerSupport).mockReturnValue(true);
    renderWithChakra(<Component event={pastEvent} enableSummarizer />);
    const panel = await openDetail(pastEvent.title);

    expect(useEventSummarizerSupport).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('region', { name: 'AIによる要約' })).not.toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'AIで要約' }));
    expect(await within(panel).findByRole('region', { name: 'AIによる要約' })).toBeInTheDocument();
  });

  it('要約が使えない環境では、「AIで要約」を出さない', async () => {
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
    renderWithChakra(<Component event={pastEvent} enableSummarizer />);
    const panel = await openDetail(pastEvent.title);
    expect(within(panel).queryByRole('button', { name: 'AIで要約' })).not.toBeInTheDocument();
  });
});

describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s のリンク先が無いイベント', (_name, Component) => {
  const noLinkEvent = makeEvent({ started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00', event_url: '' });

  beforeEach(() => {
    mockMatchMedia(true);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  it('元ページへのリンクを出さず、詳細パネルは開ける', async () => {
    renderWithChakra(<Component event={noLinkEvent} />);
    expect(screen.queryByRole('link', { name: /を開く（新しいタブ）/ })).not.toBeInTheDocument();

    const panel = await openDetail(noLinkEvent.title);
    expect(within(panel).queryByRole('link', { name: /詳細・申し込み/ })).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: '行きたいに追加' })).toBeInTheDocument();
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
    ['県内でも会場名がなければ住所だけを出す(市町村名を重ねない)', '山梨県甲府市丸の内1-1-1', undefined, '山梨県甲府市丸の内1-1-1'],
    ['会場名が市町村名で始まっても、会場名なのでそのまま添える', '山梨県富士吉田市下吉田6-1-1', '富士吉田市役所', '富士吉田市 · 富士吉田市役所'],
  ])('%s', (_case, address, place, expected) => {
    renderWithChakra(<Component event={{ ...pastEvent, address, place }} />);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });
});

// 星の吹き出しをカードの中に描くと、カードの重なり順(zIndex)や
// 一覧の枠(overflow: hidden)に閉じ込められ、次のカードに隠れたり枠の外で切れたりする。
// 見え方そのものは jsdom では確かめられないため、カードの外(body 直下の Portal)に
// 描かれていることを確かめて、うっかりカードの中に戻すのを防ぐ。
describe.each([
  ['EventListCard', EventListCard],
  ['EventListRow', EventListRow],
])('%s の吹き出しの描画先', (_name, Component) => {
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
});

// 詳細パネルのテストで開くイベント
const UPCOMING_DETAIL_EVENT = makeEvent({
  uid: 'up-1',
  title: '甲府もくもく会 #2',
  event_url: 'https://kofu.connpass.com/event/2/',
  started_at: '2026-01-15T19:00:00+09:00',
  ended_at: '2026-01-15T21:00:00+09:00',
  place: 'サンプル会館',
  address: '山梨県甲府市丸の内1-1-1',
  accepted: 12,
  limit: 20,
});

// 以下は、旧カード(EventBody)のテストから、今のカードと1行表示にも共通する動き
// (useEventBodyData・EventDetailPanel を通るもの)を移したもの。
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
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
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

    it('ロゴの無い登録コミュニティは、頭文字の枠をコミュニティのページへのリンクにする', () => {
      mockMatchMedia(true);
      const { container } = renderWithChakra(<Component event={makeEvent({ group_key: 'houtoupm', group_name: 'Houtou.pm', group_image_url: null, is_registered_group: true })} />);
      const link = container.querySelector('a[aria-label="Houtou.pmのページを見る"]');
      expect(link).toHaveAttribute('href', '/groups/houtoupm');
      expect(link).toHaveTextContent('H');
    });

    it('サイトに登録していないコミュニティでロゴが無いときは、頭文字の枠を出さない', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={makeEvent({ group_key: 'foo', group_name: 'Foo勉強会', group_image_url: null, is_registered_group: false })} />);
      expect(screen.queryByText('F')).toBeNull();
    });

    it('コミュニティ名の分からないイベントには、識別子から頭文字を作らない', () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={makeEvent({ group_key: 'unknown', group_name: null, group_image_url: null })} />);
      expect(screen.queryByText('u')).toBeNull();
      expect(screen.queryByText('?')).toBeNull();
    });

    it('詳細パネルからコミュニティのページへ行ける', async () => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={makeEvent({ group_key: 'aibase', group_name: 'AI BASE', is_registered_group: true })} />);
      const panel = await openDetail('Sample Event');
      expect(within(panel).getByRole('link', { name: 'コミュニティを見る' })).toHaveAttribute('href', '/groups/aibase');
    });

    it.each([
      ['group_key がない', { group_key: null, group_name: 'AI BASE' }],
      ['サイト内にページがない', { group_key: 'unlisted-group', group_name: 'AI BASE', group_url: 'https://ai-base.connpass.com/', is_registered_group: false }],
    ])('%s ときは、詳細パネルに「コミュニティを見る」を出さない', async (_label, overrides) => {
      mockMatchMedia(true);
      renderWithChakra(<Component event={makeEvent(overrides)} />);
      const panel = await openDetail('Sample Event');
      expect(within(panel).getByText('AI BASE')).toBeInTheDocument();
      expect(within(panel).queryByRole('link', { name: 'コミュニティを見る' })).not.toBeInTheDocument();
    });
  });

  describe('長押しのメニュー', () => {
    const target = makeEvent({ ...pastEvent, uid: 'press-1', event_url: 'https://kofu.connpass.com/event/1/' });
    const touch = { pointerType: 'touch', isPrimary: true, clientX: 10, clientY: 10 };
    const getCardButton = () => screen.getByRole('button', { name: `${target.title} の詳細を見る` });
    const hold = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

    beforeEach(() => {
      mockMatchMedia(false);
      updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      renderWithChakra(<Component event={target} />);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('長押しで開き、指を離したクリックでは詳細を開かない', () => {
      fireEvent.pointerDown(getCardButton(), touch);
      const button = getCardButton();
      hold(500);
      fireEvent.pointerUp(button, touch);
      // クリックを起こさない(起こすと、指の下に出てきたメニューに届いてしまう)
      expect(fireEvent.touchEnd(button)).toBe(false);
      fireEvent.click(button, { detail: 1 });
      const menu = screen.getByRole('dialog');
      expect(menu).not.toHaveAccessibleName('イベントの詳細');
      expect(within(menu).getByRole('button', { name: 'イベントページを見る' })).toBeInTheDocument();
      expect(within(menu).getByRole('button', { name: 'リンクをコピー' })).toBeInTheDocument();
      fireEvent.click(within(menu).getByRole('button', { name: '気になる' }));
      expect(document.querySelector('[data-event-card] button[aria-pressed="true"]')).not.toBeNull();
      expect(getOpenEventDetailUid()).toBeNull();
    });

    it('スクロール・短い押下・2本目の指・マウスでは開かない', () => {
      const button = getCardButton();
      fireEvent.pointerDown(button, touch);
      fireEvent.pointerMove(button, { ...touch, clientY: 40 });
      hold(600);
      fireEvent.pointerDown(button, touch);
      fireEvent.pointerCancel(button, touch);
      hold(600);
      fireEvent.pointerDown(button, touch);
      hold(300);
      fireEvent.pointerUp(button, touch);
      expect(fireEvent.touchEnd(button)).toBe(true);
      hold(600);
      fireEvent.pointerDown(button, touch);
      fireEvent.pointerDown(button, { ...touch, isPrimary: false });
      hold(600);
      fireEvent.pointerDown(button, { ...touch, pointerType: 'mouse' });
      hold(600);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('スクロールの直後に触れた指では開かない', () => {
      const scrolledAt = performance.now() - 1000;
      const now = vi.spyOn(performance, 'now').mockReturnValue(scrolledAt);
      const button = getCardButton();
      fireEvent.scroll(window);
      now.mockReturnValue(scrolledAt + 100);
      fireEvent.pointerDown(button, touch);
      expect(fireEvent.contextMenu(button)).toBe(false);
      hold(600);
      expect(fireEvent.touchEnd(button)).toBe(false);
      fireEvent.click(button, { detail: 1 });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      now.mockReturnValue(scrolledAt + 400);
      fireEvent.pointerDown(button, touch);
      hold(600);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      now.mockRestore();
    });

    it('Android の長押しの合図では、ブラウザのメニューを出さずに開く', () => {
      const button = getCardButton();
      fireEvent.pointerDown(button, touch);
      expect(fireEvent.contextMenu(button)).toBe(false);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });

  describe('詳細パネルの開き方', () => {
    const upcoming = UPCOMING_DETAIL_EVENT;

    it('PC では一覧を覆わず、別のカードを押すと中身が切り替わり、Esc で閉じるとカードへフォーカスを戻す', async () => {
      mockMatchMedia(true);
      renderWithChakra(<><Component event={upcoming} /><Component event={pastEvent} /></>);
      await openDetail(upcoming.title);
      const panel = await openDetail(pastEvent.title);

      expect(screen.getAllByRole('dialog', { name: 'イベントの詳細' })).toHaveLength(1);
      expect(within(panel).getByRole('heading', { name: pastEvent.title })).toBeInTheDocument();
      expect(panel).toHaveFocus();

      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'イベントの詳細' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: `${pastEvent.title} の詳細を見る` })).toHaveFocus();
    });

    it('共有リンクで開かれたときの合図でパネルを開く', async () => {
      // 共有リンクはおもにスマホで開かれる
      mockMatchMedia(false);
      const { container } = renderWithChakra(<Component event={upcoming} />);
      act(() => {
        container.querySelector('[data-event-card]')!.dispatchEvent(new CustomEvent(EVENT_CARD_OPEN_EVENT));
      });
      expect(await screen.findByRole('dialog', { name: 'イベントの詳細' })).toBeInTheDocument();
      await act(async () => {});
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
      expect(screen.queryByRole('dialog', { name: 'イベントの詳細' })).not.toBeInTheDocument();
    });

    it('スマホで端末の共有機能がないときは、トーストから詳細パネルを開く', async () => {
      mockMatchMedia(false);
      expect(navigator.share).toBeUndefined();
      renderWithChakra(<Component event={makeEvent({ uid: 'event-1' })} />);

      fireEvent.click(screen.getByRole('button', { name: '行きたいに追加' }));
      await screen.findByText('行きたいに追加しました');
      fireEvent.click(screen.getByRole('button', { name: '友達を誘う' }));

      expect(await screen.findByRole('dialog', { name: 'イベントの詳細' })).toBeInTheDocument();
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

// 詳細パネルはカードと1行表示で同じ部品(OpenDetailButton・EventDetailPanel)を使うので、
// カードで確かめる。2つで違いうる、開くボタンとパネルのつながりは「〜の共通の動き > 詳細パネルの開き方」で確かめる。
describe('詳細パネル', () => {
  const Component = EventListCard;
  const upcoming = UPCOMING_DETAIL_EVENT;

  beforeEach(() => {
    updateTrackingData(() => EMPTY_TRACKING_DATA);
    updateMarkedEventsData(() => EMPTY_MARKED_EVENTS_DATA);
    vi.mocked(useEventSummarizerSupport).mockReturnValue(false);
  });

  describe('パネルの中身(端末で変わらないので PC で確かめる)', () => {
    beforeEach(() => mockMatchMedia(true));
    afterEach(() => {
      Reflect.deleteProperty(navigator, 'share');
    });

    it('カードを押すと外部へ移らずにパネルを開き、参加の判断に必要な情報と元ページへのボタンを出す', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      renderWithChakra(<Component event={upcoming} />);
      const panel = await openDetail(upcoming.title);

      expect(windowOpenSpy).not.toHaveBeenCalled();
      expect(within(panel).getByRole('heading', { name: upcoming.title })).toBeInTheDocument();
      expect(within(panel).getByText('開催まであと5日')).toBeInTheDocument();
      expect(within(panel).getByText('サンプル会館')).toBeInTheDocument();
      expect(within(panel).getByText('山梨県甲府市丸の内1-1-1')).toBeInTheDocument();
      expect(within(panel).getByText('12人が参加予定 / 定員20人')).toBeInTheDocument();
      expect(within(panel).getByText('説明の本文です。')).toBeInTheDocument();
      const cta = within(panel).getByRole('link', { name: '詳細・申し込みへ' });
      expect(cta).toHaveAttribute('href', upcoming.event_url);
      expect(cta).toHaveAttribute('target', '_blank');
      windowOpenSpy.mockRestore();
    });

    it('終わったイベントでは「申し込み」ではなく「イベントページを見る」にする', async () => {
      renderWithChakra(<Component event={pastEvent} />);
      const panel = await openDetail(pastEvent.title);
      expect(within(panel).getByRole('link', { name: 'イベントページを見る' })).toHaveAttribute('href', pastEvent.event_url);
      expect(within(panel).queryByText(/申し込み/)).not.toBeInTheDocument();
    });

    it('これから開催されるイベントは、パネルからカレンダーに登録できる', async () => {
      renderWithChakra(<Component event={{ ...upcoming, uid: 'event_415940@connpass.com' }} />);
      const panel = await openDetail(upcoming.title);
      await act(async () => within(panel).getByRole('button', { name: 'カレンダーに登録' }).click());
      expect(await within(panel).findByRole('menuitem', { name: 'Google カレンダー' })).toHaveAttribute('href', expect.stringMatching(/^https:\/\/calendar\.google\.com\//));
      expect(within(panel).getByRole('menuitem', { name: 'Outlook' })).toBeInTheDocument();
      expect(within(panel).getByRole('menuitem', { name: 'Apple カレンダー・その他(.ics)' })).toHaveAttribute('href', '/event/415940.ics');
    });

    it('終わったイベントのパネルには、カレンダーへの登録を出さない', async () => {
      renderWithChakra(<Component event={pastEvent} />);
      const panel = await openDetail(pastEvent.title);
      expect(within(panel).queryByRole('button', { name: 'カレンダーに登録' })).not.toBeInTheDocument();
    });

    it('アーカイブのイベントだけに「アーカイブ元を開く」を出す', async () => {
      const archive = { archive_source: 'connpass', archive_url: 'https://example.com/archive' };
      const { unmount } = renderWithChakra(<Component event={makeEvent({ ...archive, source: 'connpass' })} />);
      expect(within(await openDetail('Sample Event')).queryByRole('link', { name: 'アーカイブ元を開く' })).not.toBeInTheDocument();
      unmount();
      act(() => closeEventDetail('event-1'));

      renderWithChakra(<Component event={makeEvent({ ...archive, source: 'archive' })} />);
      expect(within(await openDetail('Sample Event')).getByRole('link', { name: 'アーカイブ元を開く' })).toHaveAttribute('href', archive.archive_url);
    });

    it('X の検索は、終わったイベントだけ開催日に絞る', async () => {
      const { unmount } = renderWithChakra(<Component event={pastEvent} />);
      const since = Math.floor(new Date('2026-01-05T00:00:00+09:00').getTime() / 1000);
      const until = Math.floor(new Date('2026-01-05T23:59:59+09:00').getTime() / 1000);
      expect(within(await openDetail(pastEvent.title)).getByRole('link', { name: '当日の様子を X で見る' }))
        .toHaveAttribute('href', `https://x.com/search?q=${encodeURIComponent(`since_time:${since} until_time:${until} "${pastEvent.title}"`)}&f=live`);
      unmount();
      act(() => closeEventDetail(pastEvent.uid));

      renderWithChakra(<Component event={upcoming} />);
      expect(within(await openDetail(upcoming.title)).getByRole('link', { name: 'X でイベントの話題を見る' }))
        .toHaveAttribute('href', `https://x.com/search?q=${encodeURIComponent(`"${upcoming.title}"`)}&f=live`);
    });

    it('中止のイベントは、日付が過ぎても X の検索を開催日に絞らず、「当日の様子」とも書かない', async () => {
      const cancelled = { ...pastEvent, open_status: 'cancelled' };
      renderWithChakra(<Component event={cancelled} />);
      expect(within(await openDetail(cancelled.title)).getByRole('link', { name: 'X でイベントの話題を見る' }))
        .toHaveAttribute('href', `https://x.com/search?q=${encodeURIComponent(`"${cancelled.title}"`)}&f=live`);
    });

    it('キーワードを、ラベル付きの1つのリストとして出す', async () => {
      renderWithChakra(<Component event={{ ...upcoming, keywords: ['初心者歓迎', 'オンライン'] }} />);
      const list = within(await openDetail(upcoming.title)).getByRole('list', { name: 'キーワード' });
      expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['初心者歓迎', 'オンライン']);
      expect(list.querySelector('ul')).toBeNull();
    });

    it('端末の共有機能がないときは、「シェア」から X とリンクのコピーを選べる', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      renderWithChakra(<Component event={{ ...upcoming, hash_tag: 'kofu' }} />);
      const panel = await openDetail(upcoming.title);

      fireEvent.click(within(panel).getByRole('button', { name: 'シェア' }));
      fireEvent.click(await within(panel).findByRole('menuitem', { name: 'X(Twitter)でシェア' }));
      expect(windowOpenSpy).toHaveBeenCalledWith(buildXShareUrl({ title: upcoming.title, url: buildEventShareUrl(upcoming.uid), hashTag: 'kofu' }));

      fireEvent.click(within(panel).getByRole('button', { name: 'シェア' }));
      fireEvent.click(await within(panel).findByRole('menuitem', { name: 'リンクをコピー' }));
      expect(writeTextSpy).toHaveBeenCalledWith(buildEventShareUrl(upcoming.uid));
      await screen.findByText('リンクをコピーしました');
      windowOpenSpy.mockRestore();
      writeTextSpy.mockRestore();
    });
  });

  // スマホのシートは閉じるときに履歴を戻すなど、閉じ方が端末で違うので両方で確かめる
  describe.each([['PC', true], ['スマホ', false]])('%s での閉じ方', (_device, isDesktop) => {
    beforeEach(() => mockMatchMedia(isDesktop));

    it('「詳細を閉じる」で閉じる', async () => {
      renderWithChakra(<Component event={upcoming} />);
      const panel = await openDetail(upcoming.title);
      fireEvent.click(within(panel).getByRole('button', { name: '詳細を閉じる' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'イベントの詳細' })).not.toBeInTheDocument());
    });

    it('パネルの中で印を付けられ、パネルは閉じない', async () => {
      renderWithChakra(<Component event={upcoming} />);
      const panel = await openDetail(upcoming.title);
      fireEvent.click(within(panel).getByRole('button', { name: '行きたいに追加' }));
      expect(within(panel).getByRole('button', { name: '行きたいから外す' })).toBeInTheDocument();
    });
  });

  it.each([
    ['会場名がなければ、住所を一度だけ出す', '山梨県甲府市丸の内1-1-1', undefined, '山梨県甲府市丸の内1-1-1'],
    ['県外でも、住所にある都道府県名は添えない', '東京都墨田区錦糸4-17-1', 'SUMIDA INNOVATION CORE', 'SUMIDA INNOVATION CORE'],
  ])('会場: %s', async (_case, address, place, expected) => {
    mockMatchMedia(true);
    renderWithChakra(<Component event={{ ...upcoming, address, place }} />);
    const panel = await openDetail(upcoming.title);
    expect(within(panel).getByText(expected)).toBeInTheDocument();
    if (address !== expected) {
      expect(within(panel).getByText(address)).toBeInTheDocument();
    }
  });

  it('connpass のイベントでは、情報元としてロゴを出し、押すとイベントページを開く', async () => {
    mockMatchMedia(true);
    renderWithChakra(<Component event={{ ...pastEvent, event_url: 'https://kofu.connpass.com/event/1/' }} />);
    const panel = await openDetail(pastEvent.title);
    expect(within(panel).getByText('情報元:')).toBeInTheDocument();
    const logoLink = within(panel).getByRole('link', { name: 'connpass' });
    expect(logoLink).toHaveAttribute('href', 'https://kofu.connpass.com/event/1/');
    expect(logoLink).toHaveAttribute('target', '_blank');
  });

  it('connpass 以外のイベントでは、情報元を出さない', async () => {
    mockMatchMedia(true);
    renderWithChakra(<Component event={{ ...pastEvent, event_url: 'https://example.com/event/1' }} />);
    const panel = await openDetail(pastEvent.title);
    expect(within(panel).getByRole('link', { name: 'イベントページを見る' })).toBeInTheDocument();
    expect(within(panel).queryByText('情報元:')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('img', { name: 'connpass' })).not.toBeInTheDocument();
  });

  describe('PC でパネルの外を押したとき', () => {
    const press = (target: Element, releasedOn = target) => {
      fireEvent.pointerDown(target);
      fireEvent.click(releasedOn, { detail: 1 });
    };
    const isOpen = () => screen.queryByRole('dialog', { name: 'イベントの詳細' }) !== null;

    beforeEach(async () => {
      mockMatchMedia(true);
      renderWithChakra(<><p>余白</p><button type={'button'}>絞り込み</button><Component event={upcoming} /></>);
      await openDetail(upcoming.title);
    });

    it('余白なら閉じる', () => {
      press(screen.getByText('余白'));
      expect(isOpen()).toBe(false);
    });

    it('ボタンやカードの星なら閉じない', () => {
      press(screen.getByRole('button', { name: '絞り込み' }));
      press(document.querySelector('[data-event-card] button[aria-pressed]')!);
      expect(isOpen()).toBe(true);
    });

    it('余白の右クリックのあとや、click のない押し方のあとに、キーボードでボタンを押しても閉じない', () => {
      const button = screen.getByRole('button', { name: '絞り込み' });
      fireEvent.pointerDown(screen.getByText('余白'), { button: 2 });
      fireEvent.click(button, { detail: 0 });
      fireEvent.pointerDown(screen.getByText('余白'));
      fireEvent.click(button, { detail: 0 });
      expect(isOpen()).toBe(true);
    });

    it('パネルの中から外へなぞったときや、文字を選択したときは閉じない', () => {
      press(screen.getByRole('heading', { name: upcoming.title, level: 2 }), document.body);
      expect(isOpen()).toBe(true);

      const selectionSpy = vi.spyOn(window, 'getSelection').mockReturnValue({ isCollapsed: false } as Selection);
      press(screen.getByText('余白'));
      expect(isOpen()).toBe(true);
      selectionSpy.mockRestore();
    });
  });

  it('PC では絞り込みでカードが消えたらパネルも閉じ、カードが戻っても開き直さない', async () => {
    mockMatchMedia(true);
    const { rerender } = renderWithChakra(<Component event={upcoming} />);
    await openDetail(upcoming.title);
    rerender(<></>);
    await waitFor(() => expect(getOpenEventDetailUid()).toBeNull());
    rerender(<Component event={upcoming} />);
    expect(screen.queryByRole('dialog', { name: 'イベントの詳細' })).not.toBeInTheDocument();
  });

  it('タブレットなど一覧と並べられない幅では、背景を覆うシートで開く', async () => {
    const original = window.matchMedia;
    mockMatchMedia(true);
    const matchAll = window.matchMedia;
    window.matchMedia = ((query: string) => ({ ...matchAll(query), matches: !query.includes('1280px') })) as typeof window.matchMedia;
    try {
      renderWithChakra(<Component event={upcoming} />);
      expect(await openDetail(upcoming.title)).toHaveAttribute('aria-modal', 'true');
    } finally {
      window.matchMedia = original;
    }
  });

  it('画面の回転でパネルがシートに変わったあとも、「戻る」でシートだけを閉じる', async () => {
    const original = window.matchMedia;
    let isWide = true;
    const changes = new Set<() => void>();
    window.matchMedia = ((media: string) => ({
      media,
      get matches() { return isWide || !media.includes('1280px'); },
      addListener: (fn: (e: unknown) => void) => changes.add(() => fn({ matches: isWide || !media.includes('1280px'), media })),
      removeListener: () => {},
      addEventListener: (_type: string, fn: (e: unknown) => void) => changes.add(() => fn({ matches: isWide || !media.includes('1280px'), media })),
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      renderWithChakra(<Component event={upcoming} />);
      await openDetail(upcoming.title);
      expect(window.history.state?.eventDetailUid).toBeUndefined();
      act(() => {
        isWide = false;
        [...changes].forEach((notify) => notify());
      });
      expect(await screen.findByRole('dialog', { name: 'イベントの詳細' })).toHaveAttribute('aria-modal', 'true');
      expect(window.history.state.eventDetailUid).toBe(upcoming.uid);
      window.history.back();
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'イベントの詳細' })).not.toBeInTheDocument());
    } finally {
      window.matchMedia = original;
    }
  });

  it('PC では最初の描画からシートにせず、履歴も積まない', async () => {
    mockMatchMedia(true);
    const pushSpy = vi.spyOn(window.history, 'pushState');
    renderWithChakra(<Component event={upcoming} />);
    expect(await openDetail(upcoming.title)).not.toHaveAttribute('aria-modal');
    expect(pushSpy).not.toHaveBeenCalled();
    pushSpy.mockRestore();
  });

  it('スマホでは端末の「戻る」でパネルだけを閉じる', async () => {
    mockMatchMedia(false);
    renderWithChakra(<Component event={upcoming} />);
    const { pathname } = window.location;
    await openDetail(upcoming.title);
    window.history.back();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'イベントの詳細' })).not.toBeInTheDocument());
    expect(window.location.pathname).toBe(pathname);
  });

  it('スマホでは「シェア」で端末の共有機能を直接呼ぶ', async () => {
    mockMatchMedia(false);
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareSpy, configurable: true });
    renderWithChakra(<Component event={{ ...upcoming, hash_tag: 'kofu' }} />);
    const panel = await openDetail(upcoming.title);
    fireEvent.click(within(panel).getByRole('button', { name: 'シェア' }));
    await waitFor(() => expect(shareSpy).toHaveBeenCalledWith({ title: upcoming.title, text: `${upcoming.title} #kofu`, url: buildEventShareUrl(upcoming.uid) }));
    Reflect.deleteProperty(navigator, 'share');
  });
});

describe('元ページへの直行リンク', () => {
  const upcoming = { started_at: '2026-01-15T19:00:00+09:00', ended_at: '2026-01-15T21:00:00+09:00' };
  const ongoing = { started_at: '2026-01-10T11:00:00+09:00', ended_at: '2026-01-10T13:00:00+09:00' };
  const ended = { started_at: pastEvent.started_at, ended_at: pastEvent.ended_at };

  it.each([
    ['開催前・connpass', { ...upcoming, event_url: 'https://kofu.connpass.com/event/1/' }],
    ['開催中・それ以外', { ...ongoing, event_url: 'https://example.com/event/1' }],
    ['終了後・connpass', { ...ended, event_url: 'https://kofu.connpass.com/event/1/' }],
  ])('標準表示では、%s のイベントに新しいタブで開く「イベントページ」のリンクを出す', (_label, overrides) => {
    mockMatchMedia(true);
    renderWithChakra(<EventListCard event={makeEvent(overrides)} />);
    const link = screen.getByRole('link', { name: 'Sample Event のイベントページを開く（新しいタブ）' });
    expect(link).toHaveTextContent('イベントページ');
    expect(link).toHaveAttribute('href', overrides.event_url);
    expect(link).toHaveAttribute('target', '_blank');

    fireEvent.click(link);
    expect(screen.queryByRole('dialog', { name: 'イベントの詳細' })).not.toBeInTheDocument();
  });

  it.each([
    ['開催前', upcoming],
    ['終了後', ended],
  ])('コンパクト表示では、%s のイベントにも出さない', (_label, overrides) => {
    mockMatchMedia(true);
    renderWithChakra(<EventListRow event={makeEvent({ ...overrides, event_url: 'https://kofu.connpass.com/event/1/' })} />);
    expect(screen.queryByRole('link', { name: /を開く（新しいタブ）/ })).not.toBeInTheDocument();
  });
});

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
