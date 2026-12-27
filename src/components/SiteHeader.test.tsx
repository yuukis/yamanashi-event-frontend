import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithChakra } from '../test/test-utils';
import { fetchEvents } from '../utils/api';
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
