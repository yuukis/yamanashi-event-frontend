import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';

const isIntroCardShareAvailable = vi.fn();

vi.mock('../utils/introCardShare', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/introCardShare')>()),
  isIntroCardShareAvailable: () => isIntroCardShareAvailable(),
}));

describe('SiteFooter', () => {
  beforeEach(() => {
    isIntroCardShareAvailable.mockReset();
  });

  it('links to the event card page', async () => {
    isIntroCardShareAvailable.mockReturnValue(true);
    const { SiteFooter } = await import('./Site');
    renderWithChakra(<SiteFooter />);

    expect(screen.getByRole('link', { name: 'イベント名刺' })).toHaveAttribute('href', '/card');
  });

  it('links to the device transfer page', async () => {
    isIntroCardShareAvailable.mockReturnValue(true);
    const { SiteFooter } = await import('./Site');
    renderWithChakra(<SiteFooter />);

    expect(screen.getByRole('link', { name: '端末の引き継ぎ' })).toHaveAttribute('href', '/sync');
  });

  it('leaves the link out where cards cannot be shown', async () => {
    isIntroCardShareAvailable.mockReturnValue(false);
    const { SiteFooter } = await import('./Site');
    renderWithChakra(<SiteFooter />);

    expect(screen.queryByRole('link', { name: 'イベント名刺' })).not.toBeInTheDocument();
  });
});
