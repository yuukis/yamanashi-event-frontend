import { describe, it, expect, beforeEach } from 'vitest';
import { act, screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { IntroCardBanner } from './IntroCardBanner';
import { INTRO_CARD_STORAGE_KEY } from '../utils/introCardStore';
import { RECEIVED_CARDS_STORAGE_KEY } from '../utils/introCardReceived';
import { notifyIntroCardsChanged } from '../utils/introCardEvents';

function saveCard(name: string) {
  localStorage.setItem(INTRO_CARD_STORAGE_KEY, JSON.stringify({ version: 1, name, profileUrl: '', avatar: '', groups: [], events: [], seenMarkedUids: [] }));
}

function saveReceived(count: number) {
  const cards = Array.from({ length: count }, (_, index) => ({
    code: `ABC23${index + 2}`,
    name: index === 0 ? '甲府 花子' : null,
    profileUrl: null,
    groups: [],
    events: [],
    place: null,
    receivedAt: `2026-12-2${7 - index}T15:00:00+09:00`,
  }));
  localStorage.setItem(RECEIVED_CARDS_STORAGE_KEY, JSON.stringify({ version: 1, cards }));
}

describe('IntroCardBanner', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('tells someone without a card what the card is for, and leaves out received cards when there are none', () => {
    renderWithChakra(<IntroCardBanner variant={'strip'} markedUids={new Set()} events={[]} />);

    expect(screen.getByRole('link', { name: '行ったイベントが、あなたの名刺に' })).toHaveAttribute('href', '/card');
    expect(screen.getByText('会場で見せて、話のきっかけに')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /もらった名刺/ })).not.toBeInTheDocument();
  });

  it('shows the owner name and the number of received cards on the strip', () => {
    saveCard('山梨 太郎');
    saveReceived(2);
    renderWithChakra(<IntroCardBanner variant={'strip'} markedUids={new Set()} events={[]} />);

    expect(screen.getByRole('link', { name: '山梨 太郎の名刺' })).toHaveAttribute('href', '/card');
    expect(screen.getByRole('link', { name: 'もらった名刺 2枚' })).toHaveAttribute('href', '/cards');
  });

  it('shows the card that came in through a transfer on the same page, without a reload', () => {
    saveCard('ふるい');
    renderWithChakra(<IntroCardBanner variant={'strip'} markedUids={new Set()} events={[]} />);
    expect(screen.getByRole('link', { name: 'ふるいの名刺' })).toBeInTheDocument();

    saveCard('あたらしい');
    saveReceived(1);
    act(() => notifyIntroCardsChanged());

    expect(screen.getByRole('link', { name: 'あたらしいの名刺' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'もらった名刺 1枚' })).toBeInTheDocument();
  });

  it('shows 枚 next to the faces so the number reads as received cards', () => {
    saveCard('山梨 太郎');
    saveReceived(2);
    renderWithChakra(<IntroCardBanner variant={'strip'} markedUids={new Set()} events={[]} />);

    expect(screen.getByRole('link', { name: 'もらった名刺 2枚' })).toHaveTextContent('2枚');
  });

  it('asks to show the card at a starred event that is on now, with that event chosen', () => {
    saveCard('山梨 太郎');
    const start = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const live = { uid: 'live@example', title: '甲斐国もくもく会 #34', event_url: 'https://example.com', started_at: start, ended_at: end, updated_at: start, open_status: 'open' };
    renderWithChakra(<IntroCardBanner variant={'strip'} markedUids={new Set(['live@example'])} events={[live]} />);

    expect(screen.getByRole('link', { name: '名刺を見せる' })).toHaveAttribute('href', '/card?place=live%40example');
    expect(screen.getByText('甲斐国もくもく会 #34 で')).toBeInTheDocument();
  });

  it('calls a card without a name あなたの名刺', () => {
    saveCard('');
    renderWithChakra(<IntroCardBanner variant={'strip'} markedUids={new Set()} events={[]} />);

    expect(screen.getByRole('link', { name: 'あなたの名刺' })).toBeInTheDocument();
  });

  it('shows the latest received card on the panel', () => {
    saveReceived(3);
    renderWithChakra(<IntroCardBanner variant={'panel'} markedUids={new Set()} events={[]} />);

    expect(screen.getByRole('heading', { name: 'イベント名刺' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'もらった名刺 3枚' })).toHaveAttribute('href', '/cards');
    expect(screen.getByText('最近: 甲府 花子 · 12/27')).toBeInTheDocument();
  });
});
