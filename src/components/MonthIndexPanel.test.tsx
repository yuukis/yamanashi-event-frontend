import { describe, it, expect, vi } from 'vitest';
import { fireEvent, renderWithChakra, screen, waitFor } from '../test/test-utils';
import { MonthIndexButton, MonthIndexPanel } from './MonthIndexPanel';

describe('MonthIndexPanel', () => {
  it('jumps to the first date of a month and disables months without events', () => {
    const onMonthActivate = vi.fn();
    renderWithChakra(
      <MonthIndexPanel year={2025}
                       isLoading={false}
                       events={[
                         { started_at: '2025-03-20T19:00:00+09:00' },
                         { started_at: '2025-03-05T19:00:00+09:00' },
                       ]}
                       onMonthActivate={onMonthActivate}
                       />,
    );

    fireEvent.click(screen.getByRole('button', { name: '3月(2件)へ移動' }));

    expect(onMonthActivate).toHaveBeenCalledWith('2025-03-05');
    expect(screen.getByRole('button', { name: '1月(0件)へ移動' })).toBeDisabled();
  });

  it('shows only the month names and keeps the counts for screen readers', () => {
    renderWithChakra(
      <MonthIndexPanel year={2025}
                       isLoading={false}
                       events={[{ started_at: '2025-03-05T19:00:00+09:00' }]}
                       onMonthActivate={vi.fn()}
                       />,
    );

    expect(screen.getByRole('button', { name: '3月(1件)へ移動' })).toHaveTextContent(/^3月$/);
    expect(screen.queryByText('1件')).not.toBeInTheDocument();
    expect(screen.queryByText('0件')).not.toBeInTheDocument();
  });

  it('shows placeholders instead of month buttons while loading', () => {
    renderWithChakra(
      <MonthIndexPanel year={2025} isLoading events={[]} onMonthActivate={vi.fn()} />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('MonthIndexButton', () => {
  it('opens the month sheet and jumps only after the sheet has closed', async () => {
    const onMonthActivate = vi.fn();
    renderWithChakra(
      <MonthIndexButton year={2025}
                        isLoading={false}
                        events={[{ started_at: '2025-07-12T10:30:00+09:00' }]}
                        onMonthActivate={onMonthActivate}
                        />,
    );

    fireEvent.click(screen.getByRole('button', { name: '月から探す' }));
    fireEvent.click(await screen.findByRole('button', { name: '7月(1件)へ移動' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(onMonthActivate).toHaveBeenCalledWith('2025-07-12');
    });
    expect(onMonthActivate).toHaveBeenCalledTimes(1);
  });

  it('is disabled while the events are loading', () => {
    renderWithChakra(
      <MonthIndexButton year={2025} isLoading events={[]} onMonthActivate={vi.fn()} />,
    );

    expect(screen.getByRole('button', { name: '月から探す' })).toBeDisabled();
  });
});
