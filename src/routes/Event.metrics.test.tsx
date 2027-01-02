import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { Link, MemoryRouter, Route, Routes, useSearchParams } from 'react-router-dom';
import { mockMatchMedia, renderWithChakra } from '../test/test-utils';
import { makeEvent, makeGroup } from '../test/fixtures';
import { fetchEvent, fetchEventDescription, fetchGroupEvents, fetchGroups } from '../utils/api';
import { sendEventViewMetric } from '../utils/metrics';
import Event from './Event';

// イベントのページを表示したときの計測(#158)。来かたの分類は getEventViewSource(src/utils/metrics.test.ts)で確かめる

vi.mock('../components/Site', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../components/Site')>()),
  SiteHeader: () => null,
  SiteFooter: () => null,
}));
vi.mock('../utils/api', () => ({
  fetchEvent: vi.fn(),
  fetchEventDescription: vi.fn(),
  fetchGroupEvents: vi.fn(),
  fetchGroups: vi.fn(),
  GROUPS_SUMMARY_FIELDS: 'key,title,sub_title,image_url,member_users_count',
}));
vi.mock('../utils/nowTicker', () => ({
  subscribeNow: () => () => {},
  getNow: () => FIXED_NOW,
}));
vi.mock('../utils/metrics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/metrics')>()),
  sendEventViewMetric: vi.fn(),
}));
const FIXED_NOW = new Date('2026-12-24T12:00:00+09:00');

const first = makeEvent({ uid: 'event_415940@connpass.com', title: '忘年会2026', group_key: 'techmujin' });
const second = makeEvent({ uid: 'event_415941@connpass.com', title: '新年会2027', group_key: 'techmujin' });

// 表示してすぐ URL の引数を消す(引き継ぎの ?sync= を消すのと同じ、置き換えの移動)
function DropSearchParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.size > 0) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  return null;
}

function renderAt(path: string) {
  renderWithChakra(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={'/'} element={<Link to={'/event/415940'}>イベントへ</Link>} />
        <Route path={'/event/:eventKey'} element={<><Event /><DropSearchParams /><Link to={'/event/415941'}>次のイベントへ</Link></>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockMatchMedia(false);
  vi.mocked(fetchEvent).mockReset().mockImplementation(async (uid) => {
    const found = [first, second].find((event) => event.uid === uid);
    return found ? { event: found, lastModified: null } : null;
  });
  vi.mocked(fetchEventDescription).mockReset().mockResolvedValue('<p>本文です。</p>');
  vi.mocked(fetchGroups).mockReset().mockResolvedValue([makeGroup({ key: 'techmujin', title: 'テック無尽' })]);
  vi.mocked(fetchGroupEvents).mockReset().mockResolvedValue({
    events: [], lastModified: null, page: 1, perPage: 20, totalCount: 0, totalPages: 0,
  });
});

describe('イベントのページを表示したときの計測', () => {
  it('画面を読み込んで最初のページとして、イベントごとに1回だけ数える', async () => {
    renderAt('/event/415940');
    await screen.findByRole('heading', { level: 1, name: /忘年会2026/ });
    // コミュニティの情報などが後から届いても、数え直さない
    await waitFor(() => expect(fetchGroups).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    expect(sendEventViewMetric).toHaveBeenCalledTimes(1);
    expect(sendEventViewMetric).toHaveBeenCalledWith({ uid: first.uid }, true);
  });

  it('画面を読み込み直さずに移ってきたときは、最初のページとしない(イベントからイベントへ移ったときも)', async () => {
    renderAt('/');
    fireEvent.click(screen.getByRole('link', { name: 'イベントへ' }));
    await screen.findByRole('heading', { level: 1, name: /忘年会2026/ });
    expect(sendEventViewMetric).toHaveBeenLastCalledWith({ uid: first.uid }, false);

    fireEvent.click(screen.getByRole('link', { name: '次のイベントへ' }));
    await screen.findByRole('heading', { level: 1, name: /新年会2027/ });
    expect(sendEventViewMetric).toHaveBeenLastCalledWith({ uid: second.uid }, false);
    expect(sendEventViewMetric).toHaveBeenCalledTimes(2);
  });

  it('読み込み中に URL の引数が消されても(置き換えの移動)、最初のページとして数える', async () => {
    let resolveEvent: (value: { event: typeof first; lastModified: null }) => void = () => {};
    vi.mocked(fetchEvent).mockReturnValue(new Promise((resolve) => { resolveEvent = resolve; }));
    renderAt('/event/415940?sync=CODE');
    await waitFor(() => expect(fetchEvent).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    resolveEvent({ event: first, lastModified: null });
    await screen.findByRole('heading', { level: 1, name: /忘年会2026/ });
    expect(sendEventViewMetric).toHaveBeenCalledWith({ uid: first.uid }, true);
  });

  it('見つからないイベントは数えない', async () => {
    renderAt('/event/999999');
    await waitFor(() => expect(fetchEvent).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    expect(sendEventViewMetric).not.toHaveBeenCalled();
  });
});
