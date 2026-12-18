import { describe, it, expect, vi } from 'vitest';
import { screen, within, fireEvent } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import Guide from './Guide';
import { GUIDE_SYNC_ANCHOR, OPERATOR_X_URL } from '../utils/site';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
  useFixedHeaderBoundary: () => ({ current: null }),
}));

vi.mock('../components/Sync', () => ({
  SyncButton: () => <button type={'button'}>この記録を他の端末に引き継ぐ</button>,
}));

describe('Guide', () => {
  it('shows the steps to join an event in order', () => {
    renderWithChakra(<Guide />);

    const steps = within(screen.getByRole('region', { name: 'イベントに参加するまで' })).getAllByRole('listitem');
    expect(steps.map((step) => within(step).getByRole('heading').textContent)).toEqual([
      'ステップ1: イベントを探す',
      'ステップ2: イベントページで確認して申し込む',
      'ステップ3: 当日、参加する',
    ]);
  });

  it('opens the first question and reveals the others on demand', async () => {
    renderWithChakra(<Guide />);

    expect(screen.getByRole('button', { name: '初めてでも参加できますか？' })).toHaveAttribute('aria-expanded', 'true');

    const fee = screen.getByRole('button', { name: '参加費はかかりますか？' });
    expect(fee).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(fee);
    expect(fee).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText(/参加費や支払い方法はイベントページで確認してください/)).toBeVisible();
  });

  it('keeps the button to carry starred events over to another device, under the sync anchor', () => {
    const { container } = renderWithChakra(<Guide />);

    const row = container.querySelector(`#${GUIDE_SYNC_ANCHOR}`) as HTMLElement;
    expect(within(row).getByRole('heading', { name: '気になるイベントに星を付ける' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'この記録を他の端末に引き継ぐ' })).toBeInTheDocument();
  });

  it('sends listing requests to the operator directly', () => {
    renderWithChakra(<Guide />);

    expect(screen.getByRole('link', { name: '運営者に連絡する' })).toHaveAttribute('href', OPERATOR_X_URL);
  });

  it('links to the blog parts page instead of embedding the widgets', () => {
    renderWithChakra(<Guide />);

    expect(screen.getByRole('link', { name: 'ブログパーツを見る' })).toHaveAttribute('href', '/widgets');
    expect(screen.queryByRole('heading', { name: 'イベントカレンダー' })).not.toBeInTheDocument();
  });
});
