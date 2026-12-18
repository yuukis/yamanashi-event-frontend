import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import { makeEvent } from '../test/fixtures';
import { EventListCard, EventListRow } from './EventListCard';
import { useEventSummarizerSupport } from './useEventSummarizerSupport';
import { updateMarkedEventsData } from '../utils/markedEventsStore';
import { EMPTY_MARKED_EVENTS_DATA } from '../utils/markedEvents';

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
    expect(screen.getByText('· kintone Café 山梨')).toBeInTheDocument();
  });

  it('showGroupName が false のときはコミュニティ名を出さない', () => {
    renderWithChakra(<Component event={event} showGroupName={false} />);
    expect(screen.queryByText(/kintone Café 山梨/)).not.toBeInTheDocument();
  });

  it('場所がなくてもコミュニティ名は出す(区切りの「·」は付けない)', () => {
    renderWithChakra(<Component event={{ ...event, address: undefined, place: undefined }} />);
    expect(screen.getByText('kintone Café 山梨')).toBeInTheDocument();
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
