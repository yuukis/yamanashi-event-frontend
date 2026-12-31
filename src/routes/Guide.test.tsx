import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, within, fireEvent } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import Guide from './Guide';
import { CUSTOMIZE_GUIDE_URL, GUIDE_SYNC_ANCHOR, OPERATOR_X_URL, SYNC_PATH } from '../utils/site';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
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
    // 回答は閉じている間も DOM にあるため、見つかるだけでなく、開くアニメーションで
    // 表示されるまで待つ。
    const answer = screen.getByText(/参加費や支払い方法はイベントページで確認してください/);
    await waitFor(() => expect(answer).toBeVisible());
  });

  it('links the star row to the starred events on the top page', () => {
    renderWithChakra(<Guide />);

    expect(screen.getByRole('link', { name: '星を付けたイベント' })).toHaveAttribute('href', '/?marked=1');
  });

  it('has its own row for using another device, under the old sync anchor, after stars and cards', () => {
    const { container } = renderWithChakra(<Guide />);

    const row = container.querySelector(`#${GUIDE_SYNC_ANCHOR}`) as HTMLElement;
    expect(within(row).getByRole('heading', { name: '別の端末で使う' })).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: '端末の引き継ぎ' })).toHaveAttribute('href', SYNC_PATH);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(headings.indexOf('別の端末で使う')).toBe(headings.indexOf('行ったイベントを名刺にする') + 1);
  });

  it('introduces the event card right after stars, which it is made from', () => {
    renderWithChakra(<Guide />);

    const headings = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(headings.indexOf('行ったイベントを名刺にする')).toBe(headings.indexOf('気になるイベントに星を付ける') + 1);
    expect(screen.getByRole('link', { name: 'イベント名刺' })).toHaveAttribute('href', '/card');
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

  it('links to the slide mode for showing upcoming events at a venue', () => {
    renderWithChakra(<Guide />);

    expect(screen.getByRole('link', { name: 'スライドモードを開く' })).toHaveAttribute('href', '/slides');
  });

  it('links to the guide for building a site for another region', () => {
    renderWithChakra(<Guide />);

    expect(screen.getByRole('link', { name: /移植の手引き/ })).toHaveAttribute('href', CUSTOMIZE_GUIDE_URL);
  });
});
