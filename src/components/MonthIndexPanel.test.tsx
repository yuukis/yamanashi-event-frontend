import { describe, it, expect, vi } from 'vitest';
import { fireEvent, renderWithChakra, screen } from '../test/test-utils';
import { MonthIndexPanel } from './MonthIndexPanel';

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

  it('shows placeholders instead of month buttons while loading', () => {
    renderWithChakra(
      <MonthIndexPanel year={2025} isLoading events={[]} onMonthActivate={vi.fn()} />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
