import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { GroupDescriptionExcerpt } from './GroupDescriptionExcerpt';

describe('GroupDescriptionExcerpt', () => {
  it('drops a leading heading that repeats the community name', () => {
    renderWithChakra(
      <GroupDescriptionExcerpt description={'<h1>富士もくもく会</h1><p>富士山周辺でもくもく会を開催しています。</p>'}
                               sourceUrl={'https://fujimokumokukai.connpass.com/'}
                               shownTexts={['富士もくもく会', '']}
                               />,
    );

    expect(screen.getByTestId('group-description')).toHaveTextContent(/^富士山周辺でもくもく会を開催しています。$/);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('sends readers to the source page when the text is cut', () => {
    renderWithChakra(
      <GroupDescriptionExcerpt description={`<p>${'あ'.repeat(400)}</p>`}
                               sourceUrl={'https://example.com/group'}
                               shownTexts={[]}
                               />,
    );

    // 描画するのは抜粋の分だけ
    expect(screen.getByTestId('group-description').textContent).toHaveLength(300);
    expect(screen.getByRole('link', { name: /続きを開催ページで読む/ })).toHaveAttribute('href', 'https://example.com/group');
  });

  it('omits the read-more link without a source page', () => {
    renderWithChakra(
      <GroupDescriptionExcerpt description={`<p>${'あ'.repeat(400)}</p>`}
                               sourceUrl={''}
                               shownTexts={[]}
                               />,
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
