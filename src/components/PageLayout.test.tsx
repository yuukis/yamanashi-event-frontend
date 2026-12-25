import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { DividedStack } from './PageLayout';

describe('DividedStack', () => {
  it('並べるものを、線で区切った入れ物に入れる', () => {
    renderWithChakra(
      <DividedStack data-testid={'stack'}>
        <div>甲斐国もくもく会</div>
        <div>テック無尽</div>
      </DividedStack>,
    );
    expect(screen.getByTestId('stack')).toHaveTextContent('甲斐国もくもく会テック無尽');
  });

  it('絞り込みで中身がなくなったら、上下の線だけを残さず何も出さない', () => {
    renderWithChakra(
      <DividedStack data-testid={'stack'}>
        {[].map((item) => <div key={item}>{item}</div>)}
        {false}
      </DividedStack>,
    );
    expect(screen.queryByTestId('stack')).not.toBeInTheDocument();
  });
});
