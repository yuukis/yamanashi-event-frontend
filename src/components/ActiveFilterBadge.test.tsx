import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { ActiveFilterBadge } from './ActiveFilterBadge';

function getByBadgeText(text: string) {
  return screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === text);
}

describe('ActiveFilterBadge', () => {
  it('renders nothing when no keyword or group is selected', () => {
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={null}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    expect(screen.queryByRole('button', { name: '絞り込みを解除' })).not.toBeInTheDocument();
  });

  it('shows the keyword filter label when a keyword is selected', () => {
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    expect(getByBadgeText('React で絞り込み中')).toBeInTheDocument();
  });

  it('renders inline alongside surrounding content instead of as a fixed overlay', () => {
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    const pill = screen.getByRole('button', { name: '絞り込みを解除' }).closest('div');
    expect(pill).not.toBeNull();
    expect(getComputedStyle(pill as HTMLElement).position).not.toBe('fixed');
  });

  it('shows the group filter label when a group is selected', () => {
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={null}
                          selectedGroupName={'甲府もくもく会'}
                          selectedAreaName={null}
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    expect(getByBadgeText('甲府もくもく会 で絞り込み中')).toBeInTheDocument();
  });

  it('shows the area filter label when an area is selected', () => {
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={null}
                          selectedGroupName={null}
                          selectedAreaName={'甲府・峡東'}
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    expect(getByBadgeText('甲府・峡東 で絞り込み中')).toBeInTheDocument();
  });

  it('calls onClearArea when clearing an area-only filter', () => {
    const onClearArea = vi.fn();
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={null}
                          selectedGroupName={null}
                          selectedAreaName={'甲府・峡東'}
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={onClearArea}
                          />,
    );

    fireEvent.click(screen.getByRole('button', { name: '絞り込みを解除' }));

    return waitFor(() => expect(onClearArea).toHaveBeenCalledTimes(1));
  });

  it('prefers the group label and clear handler when both are provided', () => {
    const onClearGroup = vi.fn();
    const onClearKeyword = vi.fn();
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={'甲府もくもく会'}
                          selectedAreaName={null}
                          onClearKeyword={onClearKeyword}
                          onClearGroup={onClearGroup}
                          onClearArea={() => {}}
                          />,
    );

    expect(getByBadgeText('甲府もくもく会 で絞り込み中')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '絞り込みを解除' }));

    return waitFor(() => {
      expect(onClearGroup).toHaveBeenCalledTimes(1);
      expect(onClearKeyword).not.toHaveBeenCalled();
    });
  });

  it('calls onClearKeyword when clearing a keyword-only filter', () => {
    const onClearKeyword = vi.fn();
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          onClearKeyword={onClearKeyword}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    fireEvent.click(screen.getByRole('button', { name: '絞り込みを解除' }));

    return waitFor(() => expect(onClearKeyword).toHaveBeenCalledTimes(1));
  });

  it('ignores repeated clicks while the clear is already pending, calling onClearKeyword only once', () => {
    const onClearKeyword = vi.fn();
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          onClearKeyword={onClearKeyword}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    const button = screen.getByRole('button', { name: '絞り込みを解除' });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);

    return waitFor(() => expect(onClearKeyword).toHaveBeenCalledTimes(1));
  });

  it('clears immediately without the pulse delay when prefers-reduced-motion is set', () => {
    // Chakra の色モードも端末設定の変化を購読するので、リスナー登録も用意する
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList);

    const onClearKeyword = vi.fn();
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          onClearKeyword={onClearKeyword}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />,
    );

    fireEvent.click(screen.getByRole('button', { name: '絞り込みを解除' }));

    expect(onClearKeyword).toHaveBeenCalledTimes(1);
  });
});

describe('ActiveFilterBadge with the starred-only filter', () => {
  it('shows a separate badge for the starred-only filter next to the other one', async () => {
    const onClearMarked = vi.fn();
    renderWithChakra(
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          isMarkedOnly
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          onClearMarked={onClearMarked}
                          />,
    );

    expect(getByBadgeText('React で絞り込み中')).toBeInTheDocument();
    expect(getByBadgeText('星付きだけ表示中')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '星付きの絞り込みを解除' }));
    await waitFor(() => expect(onClearMarked).toHaveBeenCalledTimes(1));
  });
});

describe('ActiveFilterBadge pending clear', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('cancels the pending clear when the badge goes away before it runs', () => {
    vi.useFakeTimers();
    const onClearMarked = vi.fn();
    const badge = (isMarkedOnly: boolean) => (
      <ActiveFilterBadge selectedKeyword={'React'}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          isMarkedOnly={isMarkedOnly}
                          onClearKeyword={() => {}}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          onClearMarked={onClearMarked}
                          />
    );
    const { rerender } = renderWithChakra(badge(true));

    fireEvent.click(screen.getByRole('button', { name: '星付きの絞り込みを解除' }));
    // 解除が動く前に、見出しのスイッチで先に外した
    rerender(badge(false));
    vi.advanceTimersByTime(1000);

    expect(onClearMarked).not.toHaveBeenCalled();
  });

  it('cancels the pending clear of a keyword when another keyword is picked', () => {
    vi.useFakeTimers();
    const onClearKeyword = vi.fn();
    const badge = (keyword: string) => (
      <ActiveFilterBadge selectedKeyword={keyword}
                          selectedGroupName={null}
                          selectedAreaName={null}
                          onClearKeyword={onClearKeyword}
                          onClearGroup={() => {}}
                          onClearArea={() => {}}
                          />
    );
    const { rerender } = renderWithChakra(badge('React'));

    fireEvent.click(screen.getByRole('button', { name: '絞り込みを解除' }));
    rerender(badge('Python'));
    vi.advanceTimersByTime(1000);

    expect(onClearKeyword).not.toHaveBeenCalled();
  });
});
