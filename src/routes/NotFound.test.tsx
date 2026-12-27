import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import NotFound from './NotFound';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));

describe('NotFound', () => {
  it('says the page was not found and links to the main pages', () => {
    renderWithChakra(<NotFound />);

    expect(screen.getByRole('heading', { level: 1, name: 'ページが見つかりませんでした' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'イベントを検索' })).toHaveAttribute('href', '/search');
    expect(screen.getByRole('link', { name: '今後の開催予定' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'コミュニティ' })).toHaveAttribute('href', '/groups');
    expect(screen.getByRole('link', { name: 'イベントアーカイブ' })).toHaveAttribute('href', '/events');
    expect(screen.getByRole('link', { name: 'はじめての方へ' })).toHaveAttribute('href', '/guide');
  });

  it('asks search engines not to index the page while it is shown', () => {
    const { unmount } = renderWithChakra(<NotFound />);

    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    unmount();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });
});
