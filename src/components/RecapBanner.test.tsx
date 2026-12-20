import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { RecapBanner } from './RecapBanner';

describe('RecapBanner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T12:00:00+09:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('links to the recap page', () => {
    renderWithChakra(<RecapBanner />);

    expect(screen.getByRole('link', { name: 'あなたの2026年をふりかえろう' })).toHaveAttribute('href', '/recap/2026');
  });

  it('keeps the description below the link overlay so that clicking it navigates', () => {
    renderWithChakra(<RecapBanner />);

    // jsdom では重なりを判定できないため、重ね合わせの文脈を作る opacity がないことを確かめる
    const { opacity } = getComputedStyle(screen.getByText(/参加したイベントに★をつけると/));
    expect(['', '1']).toContain(opacity);
  });

  it('is hidden outside the recap season', () => {
    vi.setSystemTime(new Date('2026-11-30T12:00:00+09:00'));
    renderWithChakra(<RecapBanner />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
