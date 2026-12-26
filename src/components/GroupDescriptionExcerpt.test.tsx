import { describe, it, expect } from 'vitest';
import { act, screen } from '@testing-library/react';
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

    // 描画するのは抜粋の分だけで、切ったところに「…」を付ける
    expect(screen.getByTestId('group-description').textContent).toBe(`${'あ'.repeat(300)}…`);
    expect(screen.getByRole('link', { name: /続きを開催ページで読む/ })).toHaveAttribute('href', 'https://example.com/group');
  });

  it('re-measures the clamp after web fonts finish loading', async () => {
    let resolveFonts: () => void = () => {};
    const ready = new Promise<void>((resolve) => { resolveFonts = resolve; });
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready, addEventListener: () => {}, removeEventListener: () => {} },
    });
    try {
      renderWithChakra(
        <GroupDescriptionExcerpt description={'<p>4行に収まる短めの説明です。</p>'}
                                 sourceUrl={'https://example.connpass.com/'}
                                 shownTexts={[]}
                                 />,
      );
      expect(screen.queryByRole('link')).not.toBeInTheDocument();

      // 代わりのフォントでは4行に収まっていたが、Web フォントの読み込み後に5行以上になった
      const description = screen.getByTestId('group-description');
      Object.defineProperty(description, 'scrollHeight', { configurable: true, value: 240 });
      Object.defineProperty(description, 'clientHeight', { configurable: true, value: 100 });
      await act(async () => {
        resolveFonts();
        await ready;
      });

      expect(screen.getByRole('link', { name: /続きをconnpassで読む/ })).toBeInTheDocument();
    } finally {
      delete (document as { fonts?: unknown }).fonts;
    }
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
