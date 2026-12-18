import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { ErrorEventBody } from './ErrorEventBody';

describe('ErrorEventBody', () => {
  it('shows the error message when provided', () => {
    renderWithChakra(<ErrorEventBody message={'Network Error'} />);

    expect(screen.getByText('イベント情報の取得に失敗しました')).toBeInTheDocument();
    expect(screen.getByText('Network Error')).toBeInTheDocument();
  });

  it('omits the detail line when no message is provided', () => {
    renderWithChakra(<ErrorEventBody message={undefined} />);

    expect(screen.getByText('イベント情報の取得に失敗しました')).toBeInTheDocument();
  });
});
