import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useStickyColumnTop } from './headerHooks';

let columnHeight = 0;
let notifyResize = () => {};
const disconnect = vi.fn();

class FakeResizeObserver {
  constructor(callback: () => void) {
    notifyResize = callback;
  }
  observe() {}
  unobserve() {}
  disconnect = disconnect;
}

function Column() {
  const { ref, top } = useStickyColumnTop<HTMLDivElement>('5rem');
  return <div ref={ref} data-testid={'column'} data-top={top} />;
}

describe('useStickyColumnTop', () => {
  beforeEach(() => {
    disconnect.mockClear();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => columnHeight);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('follows the height of the column, so that a column taller than the screen stops at its bottom', () => {
    columnHeight = 400;
    const { unmount } = render(<Column />);
    expect(screen.getByTestId('column')).toHaveAttribute('data-top', 'min(5rem, calc(100vh - 400px - 1rem))');

    columnHeight = 900;
    act(() => notifyResize());
    expect(screen.getByTestId('column')).toHaveAttribute('data-top', 'min(5rem, calc(100vh - 900px - 1rem))');

    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
