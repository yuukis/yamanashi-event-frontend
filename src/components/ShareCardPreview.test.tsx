import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { ShareCardPreview } from './ShareCardPreview';

const IMAGE_URL = 'https://hub.yamanashi.dev/ogp/group/aibase.jpg?v=abc';
const PAGE_URL = 'https://hub.yamanashi.dev/groups/aibase';

describe('ShareCardPreview', () => {
  it('shows the share card image', () => {
    renderWithChakra(<ShareCardPreview imageUrl={IMAGE_URL} pageUrl={PAGE_URL} />);

    expect(screen.getByText('共有したときの表示')).toBeInTheDocument();
    const image = screen.getByTestId('share-card-preview').querySelector('img');
    expect(image).toHaveAttribute('src', IMAGE_URL);
    expect(image).toHaveAttribute('loading', 'lazy');
  });

  it('copies the page link when the card is pressed', async () => {
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderWithChakra(<ShareCardPreview imageUrl={IMAGE_URL} pageUrl={PAGE_URL} />);

    fireEvent.click(screen.getByRole('button', { name: 'このページのリンクをコピー' }));

    expect(writeTextSpy).toHaveBeenCalledWith(PAGE_URL);
    await screen.findByText('リンクをコピーしました');
    writeTextSpy.mockRestore();
  });

  it('hides the preview when the image cannot be loaded', () => {
    renderWithChakra(<ShareCardPreview imageUrl={IMAGE_URL} pageUrl={PAGE_URL} />);

    fireEvent.error(screen.getByTestId('share-card-preview').querySelector('img')!);

    expect(screen.queryByTestId('share-card-preview')).not.toBeInTheDocument();
  });
});
