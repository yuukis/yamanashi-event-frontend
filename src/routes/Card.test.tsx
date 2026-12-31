import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithChakra } from '../test/test-utils';
import type { ApiEvent, ApiGroup } from '../types/events';

vi.mock('../components/Site', () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));

const loadSearchData = vi.fn();
vi.mock('../utils/searchData', () => ({
  loadSearchData: () => loadSearchData(),
}));

const fetchEvents = vi.fn();
vi.mock('../utils/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/api')>()),
  fetchEvents: () => fetchEvents(),
}));

const createAvatarDataUrl = vi.fn();
vi.mock('../utils/avatarImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/avatarImage')>()),
  createAvatarDataUrl: (file: Blob) => createAvatarDataUrl(file),
}));

const createIntroCardCode = vi.fn();
vi.mock('../utils/introCardShare', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/introCardShare')>()),
  createIntroCardCode: (payload: unknown) => createIntroCardCode(payload),
}));

function event(uid: string, title: string, startedAt: string, groupKey: string): ApiEvent {
  return {
    uid,
    title,
    event_url: 'https://example.com',
    started_at: startedAt,
    ended_at: startedAt,
    updated_at: startedAt,
    open_status: 'close',
    group_key: groupKey,
    group_name: groupKey === 'a' ? '○○勉強会' : '△△ミートアップ',
  };
}

const GROUPS: ApiGroup[] = [
  { key: 'a', title: '○○勉強会' },
  { key: 'b', title: '△△ミートアップ' },
  { key: 'c', title: '☆☆LT会' },
];
const EVENTS = [
  event('e1', '○○勉強会 #23', '2026-12-12T13:00:00+09:00', 'a'),
  event('e2', '△△ミートアップ vol.7', '2026-11-28T13:00:00+09:00', 'b'),
  event('e3', '○○勉強会 #22', '2026-11-14T13:00:00+09:00', 'a'),
];

function markEvents(uids: string[]) {
  const records = Object.fromEntries(uids.map((uid) => [uid, { markedAt: '2026-12-01T00:00:00.000Z' }]));
  window.localStorage.setItem('yamanashi-event-hub.marked-events.v1', JSON.stringify({ version: 1, records }));
}

async function renderCard() {
  vi.resetModules();
  const { default: Card } = await import('./Card');
  return renderWithChakra(<Card />);
}

describe('Card', () => {
  beforeEach(() => {
    window.localStorage.clear();
    loadSearchData.mockResolvedValue({ events: EVENTS, groups: GROUPS, savedAt: Date.now() });
    fetchEvents.mockResolvedValue({ events: [], lastModified: null });
    createIntroCardCode.mockReset();
    createIntroCardCode.mockResolvedValue({ code: 'ABC234', expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() });
  });

  it('starts from the latest marked events and their communities', async () => {
    markEvents(['e1', 'e2']);
    await renderCard();

    expect(await screen.findByText('○○勉強会 #23')).toBeInTheDocument();
    expect(screen.getByText('△△ミートアップ vol.7')).toBeInTheDocument();
    expect(screen.queryByText('○○勉強会 #22')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '○○勉強会 を外す' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '△△ミートアップ を外す' })).toBeInTheDocument();
  });

  it('starts empty without marked events and lets people add events from the sheet', async () => {
    const user = userEvent.setup();
    await renderCard();

    await user.click(await screen.findByRole('button', { name: 'イベントを選ぶ' }));
    const sheet = await screen.findByRole('dialog', { name: '参加したイベント' });
    await user.click(within(sheet).getByRole('button', { name: '足す: ○○勉強会 #22' }));

    expect(within(sheet).getByRole('button', { name: '外す: ○○勉強会 #22' })).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: /できた/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: '○○勉強会 #22 を外す' })).toBeInTheDocument();
    // コミュニティは自動では入らない
    expect(screen.queryByRole('button', { name: '○○勉強会 を外す' })).not.toBeInTheDocument();
  });

  it('lets people choose a community they have no events in', async () => {
    const user = userEvent.setup();
    await renderCard();

    await user.click(await screen.findByRole('button', { name: 'コミュニティを選ぶ' }));
    const sheet = await screen.findByRole('dialog', { name: 'よく行くコミュニティ' });
    await user.click(within(sheet).getByRole('button', { name: '足す: ☆☆LT会' }));
    await user.click(within(sheet).getByRole('button', { name: /できた/ }));

    await waitFor(() => expect(screen.getByRole('button', { name: '☆☆LT会 を外す' })).toBeInTheDocument());
  });

  it('reads the card again when another tab replaces it, so an edit here does not bring the old one back', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify({ version: 1, name: 'ふるい', profileUrl: '', avatar: '', groups: [], events: ['e1'], seenMarkedUids: ['e1'] }));
    await renderCard();
    expect(await screen.findByRole('textbox', { name: 'なまえ' })).toHaveValue('ふるい');

    // ほかのタブで引き継ぎを取り込んだ
    const imported = JSON.stringify({ version: 1, name: 'あたらしい', profileUrl: '', avatar: '', groups: [], events: ['e1', 'e2'], seenMarkedUids: ['e1', 'e2'] });
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', imported);
    window.dispatchEvent(new StorageEvent('storage', { key: 'yamanashi-event-hub.intro-card.v1', newValue: imported }));

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'なまえ' })).toHaveValue('あたらしい'));
    await user.click(screen.getByRole('button', { name: '△△ミートアップ vol.7 を外す' }));
    const saved = JSON.parse(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')!);
    expect(saved).toMatchObject({ name: 'あたらしい', events: ['e1'] });
  });

  it('keeps the card for the next visit', async () => {
    const user = userEvent.setup();
    markEvents(['e1']);
    const { unmount } = await renderCard();

    await user.type(await screen.findByRole('textbox', { name: 'なまえ' }), 'やまなし');
    await user.click(screen.getByRole('button', { name: '○○勉強会 #23 を外す' }));
    unmount();

    await renderCard();
    expect(await screen.findByRole('textbox', { name: 'なまえ' })).toHaveValue('やまなし');
    // 外した会は戻ってこない
    expect(screen.queryByText('○○勉強会 #23')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '○○勉強会 を外す' })).toBeInTheDocument();
  });

  it('does not keep a card that was only opened, so the site does not treat it as made', async () => {
    markEvents(['e1']);
    const { unmount } = await renderCard();
    const name = await screen.findByRole('textbox', { name: 'なまえ' });
    // 入力欄に入って出ただけでは、手を加えたことにならない
    name.focus();
    name.blur();
    unmount();

    expect(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')).toBeNull();
  });

  it('drops events and communities that are no longer in the list', async () => {
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify({
      version: 1, name: 'やまなし', profileUrl: '', avatar: '', groups: ['a', 'gone'], events: ['e1', 'gone'], seenMarkedUids: [],
    }));
    await renderCard();

    expect(await screen.findByRole('button', { name: '○○勉強会 #23 を外す' })).toBeInTheDocument();
    // 上限の数にも数えない(コミュニティ・イベントとも 1件)
    expect(screen.getAllByLabelText('1件(5件まで)')).toHaveLength(2);
    // 一覧が一時的に欠けているだけかもしれないので、開いただけでは保存した中身から消さない
    expect(JSON.parse(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')!)).toMatchObject({ groups: ['a', 'gone'], events: ['e1', 'gone'] });
  });

  it('saves only what is shown once the person changes the card', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify({
      version: 1, name: 'やまなし', profileUrl: '', avatar: '', groups: ['a', 'gone'], events: ['e1', 'gone'], seenMarkedUids: [],
    }));
    await renderCard();

    await user.type(await screen.findByRole('textbox', { name: 'なまえ' }), '!');

    await waitFor(() => expect(JSON.parse(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')!)).toMatchObject({ name: 'やまなし!', groups: ['a'], events: ['e1'] }));
  });

  describe('showing the card', () => {
    function liveEvent(): ApiEvent {
      const start = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const end = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      return { ...event('live', '△△ミートアップ vol.8', start, 'b'), ended_at: end, open_status: 'open' };
    }

    it('shows the QR straight away when no event is going on', async () => {
      const user = userEvent.setup();
      markEvents(['e1']);
      await renderCard();

      await user.click(await screen.findByRole('button', { name: '名刺を見せる' }));

      expect(await screen.findByTitle('名刺の QR コード')).toBeInTheDocument();
      expect(createIntroCardCode).toHaveBeenCalledWith({ version: 1, groups: ['a'], events: ['e1'] });
      expect(screen.getByText(/^あと/)).toBeInTheDocument();
      // カメラで読めないときのために、コードも文字で出す
      expect(screen.getByTestId('intro-card-code')).toHaveTextContent('ABC234');
      // 見せた名刺は、作ったものとして残る
      expect(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')).not.toBeNull();
    });

    it('asks which event the person is at before showing the QR', async () => {
      const user = userEvent.setup();
      fetchEvents.mockResolvedValue({ events: [liveEvent()], lastModified: null });
      await renderCard();

      await user.click(await screen.findByRole('button', { name: '名刺を見せる' }));
      const submit = await screen.findByRole('button', { name: 'QR を出す' });
      expect(submit).toBeDisabled();
      await user.click(screen.getByRole('radio', { name: /△△ミートアップ vol.8/ }));
      await user.click(submit);

      expect(await screen.findByText('△△ミートアップ vol.8 の会場で')).toBeInTheDocument();
      expect(createIntroCardCode).toHaveBeenCalledWith(expect.objectContaining({ place: 'live' }));
    });

    describe('coming from the top page with an event that is on now', () => {
      function saveCard() {
        window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', JSON.stringify({ version: 1, name: '山梨 太郎', profileUrl: '', avatar: '', groups: [], events: ['e1'], seenMarkedUids: ['e1'] }));
      }

      beforeEach(() => {
        window.history.replaceState(null, '', '/card?place=live');
        loadSearchData.mockResolvedValue({ events: [...EVENTS, liveEvent()], groups: GROUPS, savedAt: Date.now() });
      });

      afterEach(() => {
        window.history.replaceState(null, '', '/');
      });

      it('opens the place question with that event chosen, still letting people pick another', async () => {
        const user = userEvent.setup();
        saveCard();
        await renderCard();

        expect(await screen.findByRole('radio', { name: /△△ミートアップ vol\.8/ })).toBeChecked();
        expect(window.location.search).toBe('');

        await user.click(screen.getByRole('radio', { name: 'どれにも参加していない' }));
        await user.click(screen.getByRole('button', { name: 'QR を出す' }));

        expect(await screen.findByTitle('名刺の QR コード')).toBeInTheDocument();
        expect(createIntroCardCode.mock.calls[0][0]).not.toHaveProperty('place');
      });

      it('lets someone without a card make it first', async () => {
        await renderCard();

        expect(await screen.findByRole('button', { name: '名刺を見せる' })).toBeInTheDocument();
        expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      });

      it('stays on the card when the event is no longer on', async () => {
        saveCard();
        loadSearchData.mockResolvedValue({ events: EVENTS, groups: GROUPS, savedAt: Date.now() });
        await renderCard();

        expect(await screen.findByRole('button', { name: '名刺を見せる' })).toBeInTheDocument();
        expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      });
    });

    it('leaves the place out when the person is not at any of them', async () => {
      const user = userEvent.setup();
      fetchEvents.mockResolvedValue({ events: [liveEvent()], lastModified: null });
      await renderCard();

      await user.click(await screen.findByRole('button', { name: '名刺を見せる' }));
      await user.click(await screen.findByRole('radio', { name: 'どれにも参加していない' }));
      await user.click(screen.getByRole('button', { name: 'QR を出す' }));

      expect(await screen.findByTitle('名刺の QR コード')).toBeInTheDocument();
      expect(createIntroCardCode.mock.calls[0][0]).not.toHaveProperty('place');
    });

    it('asks to wait when the server limits the requests', async () => {
      const user = userEvent.setup();
      const { IntroCardIssueError } = await import('../utils/introCardShare');
      createIntroCardCode.mockRejectedValue(new IntroCardIssueError(true));
      await renderCard();

      await user.click(await screen.findByRole('button', { name: '名刺を見せる' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('少し待ってから');
    });
  });

  describe('avatar image', () => {
    const jpeg = `data:image/jpeg;base64,${btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0x10))}`;

    it('puts a picked image on the card, sends it and lets people take it off', async () => {
      const user = userEvent.setup();
      createAvatarDataUrl.mockResolvedValue(jpeg);
      const { container } = await renderCard();

      await screen.findByRole('button', { name: 'アイコンの画像を選ぶ' });
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      await user.upload(input, new File(['x'], 'me.jpg', { type: 'image/jpeg' }));

      expect(await screen.findByRole('button', { name: 'アイコンの画像を変える' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '名刺を見せる' }));
      await screen.findByTitle('名刺の QR コード');
      expect(createIntroCardCode).toHaveBeenCalledWith(expect.objectContaining({ avatar: jpeg }));

      await user.click(screen.getByRole('button', { name: '名刺に戻る' }));
      await user.click(await screen.findByRole('button', { name: 'アイコンの画像を外す' }));
      expect(screen.getByRole('button', { name: 'アイコンの画像を選ぶ' })).toBeInTheDocument();
    });

    it('tells when the image cannot be used', async () => {
      const user = userEvent.setup();
      createAvatarDataUrl.mockRejectedValue(new Error('decode'));
      const { container } = await renderCard();

      await screen.findByRole('button', { name: 'アイコンの画像を選ぶ' });
      await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(['x'], 'bad.heic', { type: 'image/heic' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('この画像は使えませんでした');
    });
  });
});
