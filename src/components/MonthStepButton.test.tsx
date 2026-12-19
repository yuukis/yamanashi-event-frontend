import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { MonthStepButton } from './MonthStepButton';

describe('MonthStepButton', () => {
  it('labels the button by direction and steps when enabled', () => {
    const onStep = vi.fn();
    renderWithChakra(<MonthStepButton direction={'next'} isDisabled={false} onStep={onStep} />);

    const button = screen.getByRole('button', { name: '次月を表示' });
    expect(button).not.toHaveAttribute('aria-disabled');
    fireEvent.click(button);

    expect(onStep).toHaveBeenCalledTimes(1);
  });

  it('stays focusable with aria-disabled instead of the disabled attribute, and ignores clicks', () => {
    const onStep = vi.fn();
    renderWithChakra(<MonthStepButton direction={'prev'} isDisabled onStep={onStep} />);

    const button = screen.getByRole('button', { name: '前月を表示' });
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute('aria-disabled', 'true');

    button.focus();
    fireEvent.click(button);

    expect(button).toHaveFocus();
    expect(onStep).not.toHaveBeenCalled();
  });
});
