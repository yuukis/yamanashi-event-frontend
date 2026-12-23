import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderWithChakra, screen } from '../test/test-utils';
import { YearArchiveNav, YearStepper } from './YearArchiveNav';

describe('YearArchiveNav', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('links every year from the current year down to the start year and marks the selected one', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00+09:00'));

    renderWithChakra(<YearArchiveNav startYear={2023} selectedYear={2025} />);

    const nav = screen.getByRole('navigation', { name: '年別アーカイブ' });
    const yearLinks = Array.from(nav.querySelectorAll('a')).filter((link) => /^\d{4}$/.test(link.textContent ?? ''));
    expect(yearLinks.map((link) => link.textContent)).toEqual(['2026', '2025', '2024', '2023']);
    expect(screen.getByRole('link', { name: '2025' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: '2024' })).toHaveAttribute('href', '/events/2024');
    expect(screen.getByRole('link', { name: '2024' })).not.toHaveAttribute('aria-current');
  });

  it('keeps the active filter on every year link', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00+09:00'));

    renderWithChakra(<YearArchiveNav startYear={2023} selectedYear={2025} yearFilter={{ group: 'shingenpy' }} />);

    expect(screen.getByRole('link', { name: '2024' })).toHaveAttribute('href', '/events/2024?group=shingenpy');
    expect(screen.getByRole('link', { name: '2026' })).toHaveAttribute('href', '/events/2026?group=shingenpy');
    expect(screen.getByRole('link', { name: '年ごとのまとめを見る →' })).toHaveAttribute('href', '/events');
  });
});

describe('YearStepper', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows both neighbours in the middle of the range', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00+09:00'));

    renderWithChakra(<YearStepper startYear={2010} year={2025} />);

    expect(screen.getByRole('link', { name: /2024年/ })).toHaveAttribute('href', '/events/2024');
    expect(screen.getByRole('link', { name: /2026年/ })).toHaveAttribute('href', '/events/2026');
  });

  it('hides the links that would leave the archive range', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00+09:00'));

    const { unmount } = renderWithChakra(<YearStepper startYear={2010} year={2010} />);
    expect(screen.queryByRole('link', { name: /2009年/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /2011年/ })).toBeInTheDocument();
    unmount();

    renderWithChakra(<YearStepper startYear={2010} year={2026} />);
    expect(screen.getByRole('link', { name: /2025年/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /2027年/ })).not.toBeInTheDocument();
  });

  it('keeps the active filter when stepping to the previous or next year', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00+09:00'));

    renderWithChakra(<YearStepper startYear={2010} year={2025} yearFilter={{ keyword: 'もくもく会' }} />);

    expect(screen.getByRole('link', { name: /2024年/ })).toHaveAttribute('href', `/events/2024?keyword=${encodeURIComponent('もくもく会')}`);
    expect(screen.getByRole('link', { name: /2026年/ })).toHaveAttribute('href', `/events/2026?keyword=${encodeURIComponent('もくもく会')}`);
  });
});
