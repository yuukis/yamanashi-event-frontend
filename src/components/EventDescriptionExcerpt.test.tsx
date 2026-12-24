import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithChakra } from '../test/test-utils';
import { fetchEventDescription } from '../utils/api';
import { EventDescriptionExcerpt } from './EventDescriptionExcerpt';

vi.mock('../utils/api', () => ({
  fetchEventDescription: vi.fn(),
}));

const URL = 'https://kofu.connpass.com/event/1/';

describe('EventDescriptionExcerpt', () => {
  beforeEach(() => {
    vi.mocked(fetchEventDescription).mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('短い説明文は全部出し、「続きを読む」は出さない', async () => {
    vi.mocked(fetchEventDescription).mockResolvedValue('<h2>概要</h2><p>勉強会です。</p>');
    renderWithChakra(<EventDescriptionExcerpt eventUid={'a'} eventUrl={URL} descriptionYear={2025} />);
    expect(await screen.findByText('勉強会です。')).not.toHaveStyle({ fontWeight: '700' });
    expect(screen.getByText('概要')).toHaveStyle({ fontWeight: '700' });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(fetchEventDescription).toHaveBeenCalledWith('a', { year: 2025 });
  });

  it('冒頭がタイトルやキャッチコピーの繰り返しなら省き、本文の途中にあるものは残す', async () => {
    vi.mocked(fetchEventDescription).mockResolvedValue('<h1>もくもく会 ＃2</h1><h2>楽しもう！</h2><p>本文です。</p><p>楽しもう！</p>');
    renderWithChakra(<EventDescriptionExcerpt eventUid={'a'} eventUrl={URL} shownTexts={['もくもく会 #2', '楽しもう！']} />);
    expect((await screen.findByTestId('event-description-excerpt')).textContent).toBe('本文です。楽しもう！');
  });

  it('タイトルしか書かれていないときは、そのまま出す', async () => {
    vi.mocked(fetchEventDescription).mockResolvedValue('<p>もくもく会</p>');
    renderWithChakra(<EventDescriptionExcerpt eventUid={'a'} eventUrl={URL} shownTexts={['もくもく会', '']} />);
    expect(await screen.findByText('もくもく会')).toBeInTheDocument();
  });

  it('枠に収まらないときは、続きを元ページで読むリンクを出す', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(400);
    vi.mocked(fetchEventDescription).mockResolvedValue('<p>勉強会です。</p>');
    renderWithChakra(<EventDescriptionExcerpt eventUid={'a'} eventUrl={URL} />);
    const link = await screen.findByRole('link', { name: '続きをconnpassで読む' });
    expect(link).toHaveAttribute('href', URL);
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('長い説明文は途中までしか描画せず、HTML は文字として扱う', async () => {
    vi.mocked(fetchEventDescription).mockResolvedValue(`<p>${'あ'.repeat(700)}</p><p>最後の段落</p><img src=x onerror=alert(1)>`);
    renderWithChakra(<EventDescriptionExcerpt eventUid={'a'} eventUrl={URL} />);
    const body = await screen.findByTestId('event-description-excerpt');
    expect(body).toHaveTextContent('あ'.repeat(600));
    expect(screen.queryByText('最後の段落')).not.toBeInTheDocument();
    expect(body.querySelector('img')).toBeNull();
    expect(screen.getByRole('link', { name: '続きをconnpassで読む' })).toBeInTheDocument();
  });

  it('取得できなかったときと、説明文がないときは、その旨を出す', async () => {
    vi.mocked(fetchEventDescription).mockRejectedValueOnce(new Error('network'));
    const { unmount } = renderWithChakra(<EventDescriptionExcerpt eventUid={'a'} eventUrl={URL} />);
    expect(await screen.findByText('説明文を読み込めませんでした。')).toBeInTheDocument();
    unmount();
    vi.mocked(fetchEventDescription).mockResolvedValue('');
    renderWithChakra(<EventDescriptionExcerpt eventUid={'a'} eventUrl={URL} />);
    expect(await screen.findByText('説明文はありません。')).toBeInTheDocument();
  });
});
