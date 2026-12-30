import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { renderWithChakra } from '../test/test-utils';
import { fetchEvents } from '../utils/api';
import { MAIN_CONTENT_ID } from '../utils/layout';
import { SEARCH_INPUT_ID } from '../utils/siteSearch';
import { SiteHeader } from './Site';

vi.mock('../utils/api', () => ({ fetchEvents: vi.fn() }));
vi.mock('./Notification', () => ({ NotificationButton: () => <button>お知らせ</button> }));

describe('ヘッダーの検索アイコン', () => {
  beforeEach(() => {
    vi.mocked(fetchEvents).mockReset().mockResolvedValue({ events: [], lastModified: null });
  });

  it('カレンダーとお知らせの間にあり、検索ページへ移る', () => {
    renderWithChakra(<MemoryRouter><SiteHeader /></MemoryRouter>);
    const link = screen.getAllByRole('link', { name: 'イベントを検索' })[0];
    expect(link).toHaveAttribute('href', '/search');
    const calendar = screen.getAllByRole('button', { name: /カレンダー/ })[0];
    const notification = screen.getAllByRole('button', { name: 'お知らせ' })[0];
    expect(calendar.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link.compareDocumentPosition(notification) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('検索ページでは、開き直さずに入力欄へ移る。新しいタブで開く操作は邪魔しない', () => {
    renderWithChakra(<MemoryRouter><SiteHeader /><input id={SEARCH_INPUT_ID} /></MemoryRouter>);
    const link = screen.getAllByRole('link', { name: 'イベントを検索' })[0];
    // fireEvent は、既定の動きが止められると false を返す
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(document.getElementById(SEARCH_INPUT_ID)).not.toHaveFocus();
    expect(fireEvent.click(link)).toBe(false);
    expect(document.getElementById(SEARCH_INPUT_ID)).toHaveFocus();
  });
});

describe('メインコンテンツへのスキップリンク', () => {
  beforeEach(() => {
    vi.mocked(fetchEvents).mockReset().mockResolvedValue({ events: [], lastModified: null });
  });

  it('最初のフォーカス先で、本文の id へ移動する', async () => {
    const user = userEvent.setup();
    renderWithChakra(
      <MemoryRouter>
        <SiteHeader />
        <main id={MAIN_CONTENT_ID}>本文</main>
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'メインコンテンツへ移動' });
    expect(link).toHaveAttribute('href', `#${MAIN_CONTENT_ID}`);
    expect(document.getElementById(MAIN_CONTENT_ID)).toBeInTheDocument();
    expect(screen.getAllByRole('link')[0]).toBe(link);
    await user.tab();
    expect(link).toHaveFocus();
  });

  it('普段は視覚的に隠している', () => {
    renderWithChakra(<MemoryRouter><SiteHeader /></MemoryRouter>);
    const link = screen.getByRole('link', { name: 'メインコンテンツへ移動' });
    expect(link).toHaveStyle({
      position: 'absolute',
      width: '1px',
      height: '1px',
      overflow: 'hidden',
    });
  });
});
