import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { renderWithChakra, mockMatchMedia } from '../test/test-utils';
import Group from './Group';
import { makeEvent, makeGroupDetail } from '../test/fixtures';
import { ANCHOR_NOT_RENDERED_EVENT } from '../utils/hashScroll';
import { getEventAnchorId } from '../utils/eventAnchors';
import { fetchGroup, fetchGroupEvents, fetchGroupStartYear } from '../utils/api';
import { buildGroupOgpPath, rankGroupKeywords } from '../utils/groupOgp';

const FIXED_NOW = new Date('2026-01-10T12:00:00+09:00');

vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));

vi.mock('../utils/api', () => ({
  fetchGroup: vi.fn(),
  fetchGroupEvents: vi.fn(),
  fetchGroupStartYear: vi.fn(),
}));

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
  FooterLastModified: () => null,
  STICKY_HEADING_TOP: '0',
  STICKY_HEADING_STUCK_SHADOW: 'none',
}));

function renderGroupPage(groupKey = 'aibase') {
  return renderWithChakra(
    <MemoryRouter initialEntries={[`/groups/${groupKey}`]}>
      <Routes>
        <Route path={'/groups/:groupKey'} element={<Group />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Group', () => {
  beforeEach(() => {
    mockMatchMedia(true);
    vi.mocked(fetchGroup).mockReset();
    vi.mocked(fetchGroupEvents).mockReset();
    vi.mocked(fetchGroupStartYear).mockReset();
    vi.mocked(fetchGroupStartYear).mockResolvedValue(null);
  });

  it('shows profile and about placeholders while the community is loading', () => {
    vi.mocked(fetchGroup).mockReturnValue(new Promise(() => {}));
    vi.mocked(fetchGroupEvents).mockReturnValue(new Promise(() => {}));

    renderGroupPage();

    expect(screen.getByTestId('group-detail-skeleton')).toBeInTheDocument();
    expect(screen.getByTestId('group-detail-skeleton-about')).toBeInTheDocument();
    expect(screen.getByTestId('group-detail-skeleton-links')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('renders the community profile with description, stats and external links', async () => {
    mockMatchMedia(false);
    vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({
      key: 'aibase',
      title: 'AI BASE',
      sub_title: '山梨の生成AIコミュニティ',
      url: 'https://aibase.connpass.com/',
      description: '<h2>紹介</h2><p><strong>『AI BASE』</strong>は生成AIに興味がある山梨のコミュニティです。<a href="https://discord.gg/example">Discord</a></p>',
      member_users_count: 44,
    }));
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [
        makeEvent({ uid: 'future-1', title: 'AI BASE #10', group_key: 'aibase', started_at: '2026-02-01T09:00:00+09:00', ended_at: '2026-02-01T10:00:00+09:00', open_status: 'open', keywords: ['生成AI'] }),
        makeEvent({ uid: 'past-1', title: 'AI BASE #9', group_key: 'aibase', started_at: '2025-12-07T09:00:00+09:00', ended_at: '2025-12-07T10:00:00+09:00', open_status: 'close' }),
      ],
      lastModified: null,
      page: 1,
      perPage: 20,
      totalCount: 2,
      totalPages: 1,
    });

    renderGroupPage();

    expect(await screen.findByRole('heading', { name: 'AI BASE', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'コミュニティについて', level: 2 })).toBeInTheDocument();
    expect(fetchGroupEvents).toHaveBeenCalledWith('aibase', { perPage: 20, order: 'desc' });
    expect(screen.getByText('山梨の生成AIコミュニティ')).toBeInTheDocument();
    // 説明はプロフィールの帯に、見出しも本文も同じ大きさの一続きの文として抜粋する
    const excerpt = screen.getByTestId('group-about-excerpt');
    const description = within(excerpt).getByTestId('group-description');
    expect(description).toHaveTextContent('紹介 『AI BASE』は生成AIに興味がある山梨のコミュニティです。Discord');
    expect(description.querySelector('a, strong, h1, h2, h3, h4, h5, h6')).toBeNull();
    // 4行に収まっているあいだは、続きへのリンクを出さない
    expect(within(excerpt).queryByRole('link')).not.toBeInTheDocument();
    Object.defineProperty(description, 'scrollHeight', { configurable: true, value: 240 });
    Object.defineProperty(description, 'clientHeight', { configurable: true, value: 100 });
    fireEvent(window, new Event('resize'));
    const readMoreLink = await within(excerpt).findByRole('link', { name: '続きを読む' });
    expect(readMoreLink).toHaveAttribute('href', 'https://aibase.connpass.com/');
    expect(readMoreLink).toHaveAttribute('target', '_blank');
    // サイドバーはリンクだけになる
    const links = screen.getByTestId('group-about');
    expect(within(links).getByRole('heading', { name: 'リンク', level: 2 })).toBeInTheDocument();
    expect(within(links).queryByTestId('group-description')).not.toBeInTheDocument();
    expect(screen.getByTestId('group-stat-events')).toHaveTextContent('開催イベント2件');
    expect(screen.getByTestId('group-stat-since')).toHaveTextContent('活動開始2025年');
    expect(screen.getByTestId('group-stat-members')).toHaveTextContent('メンバー44人');
    // 初回取得で活動開始年が確定した(全ページ読み込み済み)ので、集計
    // エンドポイントへは問い合わせない
    expect(fetchGroupStartYear).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: /イベントに参加する/ })).toHaveAttribute('href', 'https://aibase.connpass.com/');
    expect(screen.getByRole('link', { name: 'RSS' }))
      .toHaveAttribute('href', 'https://feed.event.yamanashi.dev/aibase/feed.xml');
    expect(screen.getByRole('link', { name: 'ブログパーツ' })).toHaveAttribute('href', '#blog-parts');
    const feedLink = document.head.querySelector('link[rel="alternate"][type="application/rss+xml"]');
    expect(feedLink).toHaveAttribute('href', 'https://feed.event.yamanashi.dev/aibase/feed.xml');
    expect(feedLink).toHaveAttribute('title', 'AI BASE - 新着・更新イベント');
    expect(screen.getByRole('heading', { name: '今後の開催予定' })).toBeInTheDocument();
    expect(screen.getByText('AI BASE #10')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '過去のイベント' })).toBeInTheDocument();
    expect(screen.getByText('AI BASE #9')).toBeInTheDocument();
    // ブログパーツもほかの節と同じ見出しの並びで、「#blog-parts」の行き先の節に名前を付ける
    expect(screen.getByRole('heading', { level: 2, name: 'ブログパーツ' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'ブログパーツ' })).toHaveAttribute('id', 'blog-parts');
    expect(document.title).toBe('AI BASE - 山梨のITコミュニティ | Yamanashi Developer Hub');
    // 共有カードの見本は、ページの案内(og:image)と同じ画像の URL にする
    const preview = screen.getByTestId('share-card-preview').querySelector('img');
    expect(preview).toHaveAttribute('src', `https://hub.yamanashi.dev${buildGroupOgpPath(
      { key: 'aibase', title: 'AI BASE', sub_title: '山梨の生成AIコミュニティ', image_url: makeGroupDetail().image_url },
      rankGroupKeywords([makeEvent({ keywords: ['生成AI'] })]),
    )}`);
  });

  it('omits the about area when neither a description nor external links exist', async () => {
    vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({
      key: 'quiet-group',
      title: 'Quiet Group',
      url: '',
      description: '',
    }));
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [],
      lastModified: null,
      page: 1,
      perPage: 20,
      totalCount: 0,
      totalPages: 0,
    });

    renderGroupPage('quiet-group');

    expect(await screen.findByRole('heading', { name: 'Quiet Group', level: 1 })).toBeInTheDocument();
    expect(screen.queryByTestId('group-about')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'コミュニティについて' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'フォロー・共有', level: 2 })).toBeInTheDocument();
  });

  it('shows a compact links area when a description does not exist', async () => {
    vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({
      key: 'links-only-group',
      title: 'Links Only Group',
      description: '',
    }));
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [],
      lastModified: null,
      page: 1,
      perPage: 20,
      totalCount: 0,
      totalPages: 0,
    });

    renderGroupPage('links-only-group');

    expect(await screen.findByRole('heading', { name: 'Links Only Group', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'リンク', level: 2 })).toBeInTheDocument();
    expect(screen.queryByTestId('group-about-excerpt')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'コミュニティについて' })).not.toBeInTheDocument();
  });

  it('shows a not-found message when the group does not exist', async () => {
    const notFoundError = Object.assign(new Error('Request failed with status code 404'), {
      response: { status: 404 },
    });
    vi.mocked(fetchGroup).mockRejectedValue(notFoundError);
    vi.mocked(fetchGroupEvents).mockRejectedValue(notFoundError);

    renderGroupPage('missing');

    expect(await screen.findByText('コミュニティが見つかりませんでした')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'トップページでイベントを見る' })).toHaveAttribute('href', '/');
  });

  it('shows a message when the community has no upcoming events', async () => {
    vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [], lastModified: null, page: 1, perPage: 20, totalCount: 0, totalPages: 0,
    });

    renderGroupPage();

    expect(await screen.findByText('現在予定されているイベントはありません。')).toBeInTheDocument();
  });

  describe('event reports', () => {
    const emptyEventsPage = { events: [], lastModified: null, page: 1, perPage: 20, totalCount: 0, totalPages: 1 };

    it('shows the reports in the sidebar on PC, and right after the past events on phones', async () => {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'ura-techmujin', title: '裏テック無尽' }));
      vi.mocked(fetchGroupEvents).mockResolvedValue(emptyEventsPage);

      renderGroupPage('ura-techmujin');

      const sidebar = await screen.findByTestId('group-sidebar');
      expect(within(sidebar).getByText('開催レポート')).toBeInTheDocument();
      expect(within(sidebar).getByText('初夏の裏テック無尽を開催しました')).toBeInTheDocument();
      const mobile = screen.getByTestId('group-reports-mobile');
      expect(within(mobile).getByText('初夏の裏テック無尽を開催しました')).toBeInTheDocument();
      expect(mobile.previousElementSibling).toContainElement(screen.getByRole('heading', { name: '過去のイベント' }));
      expect(mobile.nextElementSibling).toHaveAttribute('id', 'blog-parts');
    });

    it('shows no heading for a community without reports', async () => {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockResolvedValue(emptyEventsPage);

      renderGroupPage();

      await screen.findByTestId('group-sidebar');
      expect(screen.queryByText('開催レポート')).not.toBeInTheDocument();
    });
  });

  describe('featured keywords', () => {
    it('shows up to 5 keywords ordered by frequency across the first page of events', async () => {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockResolvedValue({
        events: [
          makeEvent({ uid: 'e1', group_key: 'aibase', keywords: ['AI', '初心者歓迎', 'LT会'] }),
          makeEvent({ uid: 'e2', group_key: 'aibase', keywords: ['AI', '初心者歓迎'] }),
          makeEvent({ uid: 'e3', group_key: 'aibase', keywords: ['AI', 'ハンズオン', 'Python', 'もくもく会'] }),
        ],
        lastModified: null, page: 1, perPage: 20, totalCount: 3, totalPages: 1,
      });

      renderGroupPage();

      await screen.findByRole('heading', { name: 'AI BASE', level: 1 });
      const keywordArea = within(screen.getByTestId('group-featured-keywords'));

      // AI(3), 初心者歓迎(2), 残りは頻度1のため出現順で上位5件になる
      expect(keywordArea.getByText('AI')).toBeInTheDocument();
      expect(keywordArea.getByText('初心者歓迎')).toBeInTheDocument();
      expect(keywordArea.getByText('LT会')).toBeInTheDocument();
      expect(keywordArea.getByText('ハンズオン')).toBeInTheDocument();
      expect(keywordArea.getByText('Python')).toBeInTheDocument();
      expect(keywordArea.queryByText('もくもく会')).not.toBeInTheDocument();
    });

    it('shows nothing when the first page of events has no keywords', async () => {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockResolvedValue({
        events: [makeEvent({ uid: 'e1', group_key: 'aibase', keywords: [] })],
        lastModified: null, page: 1, perPage: 20, totalCount: 1, totalPages: 1,
      });

      renderGroupPage();

      await screen.findByRole('heading', { name: 'AI BASE', level: 1 });

      expect(screen.queryByTestId('group-stat-events')).toBeInTheDocument();
      expect(screen.queryByTestId('group-featured-keywords')).not.toBeInTheDocument();
    });

    it('keeps the keyword set fixed to the first page after loading more past events', async () => {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockImplementation(async (_key, options) => {
        if (options?.page === 2) {
          return {
            events: [makeEvent({ uid: 'old-1', group_key: 'aibase', open_status: 'close', keywords: ['レガシー'] })],
            lastModified: null, page: 2, perPage: 20, totalCount: 21, totalPages: 2,
          };
        }
        return {
          events: Array.from({ length: 20 }).map((_, i) => makeEvent({
            uid: `e${i}`,
            group_key: 'aibase',
            open_status: 'close',
            keywords: ['AI'],
          })),
          lastModified: null, page: 1, perPage: 20, totalCount: 21, totalPages: 2,
        };
      });

      renderGroupPage();
      await screen.findByRole('heading', { name: 'AI BASE', level: 1 });
      const keywordArea = within(screen.getByTestId('group-featured-keywords'));
      expect(keywordArea.getByText('AI')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: '過去のイベントをもっと見る' }));

      await waitFor(() => {
        expect(screen.queryByRole('button', { name: '過去のイベントをもっと見る' })).not.toBeInTheDocument();
      });
      expect(keywordArea.queryByText('レガシー')).not.toBeInTheDocument();
    });
  });

  it('keeps the fixed header visible when jumping to the blog parts section', async () => {
    vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
    vi.mocked(fetchGroupEvents).mockResolvedValue({
      events: [], lastModified: null, page: 1, perPage: 20, totalCount: 0, totalPages: 0,
    });
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    renderGroupPage();
    await screen.findByRole('heading', { name: 'AI BASE', level: 1 });

    fireEvent.click(screen.getByRole('link', { name: 'ブログパーツ' }));

    expect(window.location.hash).toBe('#blog-parts');
    const dispatchedTypes = dispatchSpy.mock.calls.map(([event]) => (event as Event).type);
    // 素のアンカー遷移でスクロール位置がずれてヘッダーが消えないよう、
    // scrollToCurrentHashと同じくsite-header-showを発火させる
    expect(dispatchedTypes).toContain('site-header-show');
    expect(document.getElementById('blog-parts')?.scrollIntoView).toHaveBeenCalled();
  });

  describe('paginated past events', () => {
    function makePastEvents(count: number, offset: number) {
      return Array.from({ length: count }).map((_, i) => {
        const n = offset + i;
        return makeEvent({
          uid: `past-${n}`,
          title: `AI BASE #${n}`,
          group_key: 'aibase',
          started_at: `2020-01-${String((n % 28) + 1).padStart(2, '0')}T09:00:00+09:00`,
          ended_at: `2020-01-${String((n % 28) + 1).padStart(2, '0')}T10:00:00+09:00`,
          open_status: 'close',
        });
      });
    }

    function mockTwoPageGroup() {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockImplementation(async (_key, options) => {
        if (options?.page === 2) {
          return { events: makePastEvents(12, 20), lastModified: null, page: 2, perPage: 20, totalCount: 32, totalPages: 2 };
        }
        return { events: makePastEvents(20, 0), lastModified: null, page: 1, perPage: 20, totalCount: 32, totalPages: 2 };
      });
    }

    it('loads the first page and shows a "load more" button while more pages remain', async () => {
      mockTwoPageGroup();

      renderGroupPage();

      expect(await screen.findByText('AI BASE #0')).toBeInTheDocument();
      expect(screen.getByText('AI BASE #19')).toBeInTheDocument();
      expect(screen.queryByText('AI BASE #20')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '過去のイベントをもっと見る' })).toBeInTheDocument();
      // 全ページ読み込み前は「活動開始」年が不正確になるため表示しない
      expect(screen.queryByTestId('group-stat-since')).not.toBeInTheDocument();
      expect(screen.getByTestId('group-stat-events')).toHaveTextContent('開催イベント32件');
    });

    it('fetches the start year from the summary endpoint while pagination is incomplete, showing a placeholder until it resolves', async () => {
      mockTwoPageGroup();
      let resolveStartYear: (year: number | null) => void = () => {};
      vi.mocked(fetchGroupStartYear).mockReturnValue(new Promise((resolve) => {
        resolveStartYear = resolve;
      }));

      renderGroupPage();

      await screen.findByText('AI BASE #0');
      expect(fetchGroupStartYear).toHaveBeenCalledWith('aibase');
      expect(screen.getByTestId('group-stat-since-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('group-stat-since')).not.toBeInTheDocument();

      resolveStartYear(2016);

      expect(await screen.findByTestId('group-stat-since')).toHaveTextContent('活動開始2016年');
      expect(screen.queryByTestId('group-stat-since-loading')).not.toBeInTheDocument();
    });

    it('clears the placeholder without getting stuck when the start year summary request fails', async () => {
      mockTwoPageGroup();
      let rejectStartYear: (err: Error) => void = () => {};
      vi.mocked(fetchGroupStartYear).mockReturnValue(new Promise((_resolve, reject) => {
        rejectStartYear = reject;
      }));

      renderGroupPage();

      await screen.findByText('AI BASE #0');
      expect(screen.getByTestId('group-stat-since-loading')).toBeInTheDocument();

      rejectStartYear(new Error('Network Error'));

      await waitFor(() => {
        expect(screen.queryByTestId('group-stat-since-loading')).not.toBeInTheDocument();
      });
      expect(screen.queryByTestId('group-stat-since')).not.toBeInTheDocument();
    });

    it('appends the next page and hides the button once every page is loaded', async () => {
      mockTwoPageGroup();

      renderGroupPage();
      await screen.findByText('AI BASE #0');

      fireEvent.click(screen.getByRole('button', { name: '過去のイベントをもっと見る' }));

      expect(await screen.findByText('AI BASE #31')).toBeInTheDocument();
      expect(screen.getByText('AI BASE #0')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '過去のイベントをもっと見る' })).not.toBeInTheDocument();
      expect(fetchGroupEvents).toHaveBeenLastCalledWith('aibase', { page: 2, perPage: 20, order: 'desc' });
      expect(screen.getByTestId('group-stat-since')).toHaveTextContent('活動開始2020年');
    });

    it('共有されたイベントがまだ読み込んでいない過去にあるとき、見つかるまで読み込んで移動する', async () => {
      mockTwoPageGroup();
      const scrollSpy = vi.fn();
      const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
      HTMLElement.prototype.scrollIntoView = scrollSpy;
      renderGroupPage();
      await screen.findByText('AI BASE #0');
      const anchorId = getEventAnchorId('past-31');
      window.dispatchEvent(new CustomEvent(ANCHOR_NOT_RENDERED_EVENT, { detail: anchorId }));

      expect(await screen.findByText('AI BASE #31')).toBeInTheDocument();
      await waitFor(() => expect(scrollSpy.mock.contexts).toContain(document.getElementById(anchorId)));
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
      window.history.replaceState(null, '', '/');
    });

    it('共有されたイベントが見つからないときは、最後まで読み込んだところで止まる', async () => {
      mockTwoPageGroup();
      renderGroupPage();
      await screen.findByText('AI BASE #0');
      window.dispatchEvent(new CustomEvent(ANCHOR_NOT_RENDERED_EVENT, { detail: 'event-missing' }));

      expect(await screen.findByText('AI BASE #31')).toBeInTheDocument();
      expect(fetchGroupEvents).toHaveBeenCalledTimes(2);
    });

    it('shows "N件以上" and a load-more button from page fullness alone, when pagination headers are unavailable (CORS)', async () => {
      // x-total-count 等はブラウザからは読めない(APIがAccess-Control-
      // Expose-Headersを設定していないため)。totalCount/totalPagesが
      // 一切取得できない状況でも、取得件数だけで「もっと見る」を
      // 出し分けられることを確認する。
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockImplementation(async (_key, options) => {
        if (options?.page === 2) {
          return { events: makePastEvents(12, 20), lastModified: null, page: 2, perPage: 20, totalCount: null, totalPages: null };
        }
        return { events: makePastEvents(20, 0), lastModified: null, page: 1, perPage: 20, totalCount: null, totalPages: null };
      });

      renderGroupPage();

      await screen.findByText('AI BASE #0');
      expect(screen.getByTestId('group-stat-events')).toHaveTextContent('開催イベント20件以上');
      expect(screen.getByRole('button', { name: '過去のイベントをもっと見る' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: '過去のイベントをもっと見る' }));

      expect(await screen.findByText('AI BASE #31')).toBeInTheDocument();
      expect(screen.getByTestId('group-stat-events')).toHaveTextContent('開催イベント32件');
      expect(screen.queryByRole('button', { name: '過去のイベントをもっと見る' })).not.toBeInTheDocument();
    });

    it('shows an error and keeps the button clickable to retry when loading more fails', async () => {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockImplementation(async (_key, options) => {
        if (options?.page === 2) {
          throw new Error('Network Error');
        }
        return { events: makePastEvents(20, 0), lastModified: null, page: 1, perPage: 20, totalCount: 32, totalPages: 2 };
      });

      renderGroupPage();
      await screen.findByText('AI BASE #0');

      fireEvent.click(screen.getByRole('button', { name: '過去のイベントをもっと見る' }));

      expect(await screen.findByText('読み込みに失敗しました(Network Error)')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '過去のイベントをもっと見る' })).toBeEnabled();
      expect(screen.queryByText('AI BASE #20')).not.toBeInTheDocument();
    });

    it('hides the "load more" button using totalPages, even when the first page happens to be exactly full', async () => {
      // ページサイズ(20件)ちょうどで全件が収まるコミュニティ。件数だけの
      // ヒューリスティックだと「まだ続きがありそう」と誤判定してしまうが、
      // totalPagesが読める(CORSヘッダー対応済み)ならそちらを優先する。
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockResolvedValue({
        events: makePastEvents(20, 0), lastModified: null, page: 1, perPage: 20, totalCount: 20, totalPages: 1,
      });

      renderGroupPage();

      await screen.findByText('AI BASE #0');
      expect(screen.queryByRole('button', { name: '過去のイベントをもっと見る' })).not.toBeInTheDocument();
    });

    it('falls back to the page-fullness heuristic when totalPages cannot be read (CORS)', async () => {
      vi.mocked(fetchGroup).mockResolvedValue(makeGroupDetail({ key: 'aibase', title: 'AI BASE' }));
      vi.mocked(fetchGroupEvents).mockResolvedValue({
        events: makePastEvents(20, 0), lastModified: null, page: 1, perPage: 20, totalCount: null, totalPages: null,
      });

      renderGroupPage();

      await screen.findByText('AI BASE #0');
      expect(screen.getByRole('button', { name: '過去のイベントをもっと見る' })).toBeInTheDocument();
    });
  });
});
