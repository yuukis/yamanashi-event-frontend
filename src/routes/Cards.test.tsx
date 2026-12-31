import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderWithChakra } from '../test/test-utils';
import { addReceivedCard, setReceivedCardPlaceTitle } from '../utils/introCardReceived';
import Cards from './Cards';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));

function renderCards() {
  return renderWithChakra(
    <MemoryRouter initialEntries={['/cards']}>
      <Routes>
        <Route path={'/cards'} element={<Cards />} />
        <Route path={'/card/:issuedOn/:code'} element={<div>カードを開いた</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Cards', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('lists received cards newest first with the time and place', () => {
    addReceivedCard('20261212', 'AAAAAA', { name: 'ふじ', profileUrl: null, avatar: null, groups: [], events: [], place: null }, new Date('2026-12-12T12:00:00+09:00'));
    addReceivedCard('20261230', 'BBBBBB', { name: 'やまなし', profileUrl: null, avatar: null, groups: [], events: [], place: 'p' }, new Date('2026-12-30T21:40:00+09:00'));
    setReceivedCardPlaceTitle('20261230/BBBBBB', '□□もくもく会 #41');
    renderCards();

    const links = within(screen.getByRole('main')).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['やまなし', 'ふじ']);
    expect(links[0]).toHaveAttribute('href', '/card/20261230/BBBBBB');
    expect(screen.getByText('12/30 21:40・□□もくもく会 #41 の会場で')).toBeInTheDocument();
  });

  it('opens a card from a typed code, in any case', async () => {
    const user = userEvent.setup();
    renderCards();

    expect(screen.getByText('まだありません')).toBeInTheDocument();
    const open = screen.getByRole('button', { name: '開く' });
    expect(open).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: '名刺のコード' }), 'abc234');
    await user.click(open);

    expect(await screen.findByText('カードを開いた')).toBeInTheDocument();
  });
});
