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
