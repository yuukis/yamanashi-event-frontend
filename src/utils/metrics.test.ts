import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// テストのページ(jsdom)の origin を本番のサイトとみなす。isProduction を false にすると、別のサイトの扱い
const site = vi.hoisted(() => ({ isProduction: true }));
vi.mock('./site', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./site')>()),
  get SITE_URL() {
    return site.isProduction ? window.location.origin : 'https://hub.yamanashi.dev';
  },
}));

import { installOutboundLinkMetrics, metricLinkProps, metricSurfaceProps, endFirstPageForMetrics, getEventViewSource, sendEventPageMetric, sendEventViewMetric, sendFilterMetric, sendMenuMetric, sendMetric, sendSurfaceMetric, withWidgetPreviewMark } from './metrics';

const EVENT = { uid: 'event_1@connpass.com' };

function sentBodies(beacon: ReturnType<typeof vi.fn>): unknown[] {
  return beacon.mock.calls.map(([, body]) => JSON.parse(body as string));
}

function renderLink(surface: 'card' | 'panel' = 'panel', link: 'button' | 'direct' = 'button'): HTMLAnchorElement {
  const root = document.createElement('div');
  Object.entries(metricSurfaceProps(surface, EVENT)).forEach(([name, value]) => value && root.setAttribute(name, value));
  const anchor = document.createElement('a');
  // 押しても jsdom がページを移ろうとしないよう、同じページの中への印にする
  anchor.href = '#event';
  Object.entries(metricLinkProps(link)).forEach(([name, value]) => anchor.setAttribute(name, value));
  const icon = document.createElement('span');
  anchor.append(icon);
  root.append(anchor);
  document.body.append(root);
  return anchor;
}

describe('sendMetric', () => {
  let beacon: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    site.isProduction = true;
    beacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ページを離れても届くよう、sendBeacon で受け口へ送る', () => {
    sendMetric({ action: 'outbound', place: 'card-direct', eventUid: EVENT.uid });
    expect(beacon).toHaveBeenCalledWith('/api/metrics', expect.any(String));
    expect(sentBodies(beacon)).toEqual([{ a: 'outbound', p: 'card-direct', e: EVENT.uid }]);
  });

  it('自動で操作されているブラウザからは送らない', () => {
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon, webdriver: true });
    sendMetric({ action: 'panel-open', place: 'top', eventUid: EVENT.uid });
    expect(beacon).not.toHaveBeenCalled();
  });

  it('本番のサイトでなければ送らない(開発サーバーやプレビューの操作を混ぜない)', () => {
    site.isProduction = false;
    sendMetric({ action: 'panel-open', place: 'top', eventUid: EVENT.uid });
    expect(beacon).not.toHaveBeenCalled();
  });

  it('一覧にない名前や、イベントのない「イベントに関わる操作」は送らない', () => {
    sendMetric({ action: 'outbound', place: 'top', eventUid: EVENT.uid });
    sendMetric({ action: 'outbound', place: 'card-direct' });
    expect(beacon).not.toHaveBeenCalled();
  });

  it('sendBeacon が使えないときは keepalive の fetch で送り、失敗しても例外を出さない', async () => {
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: undefined });
    const fetchMock = vi.fn(async () => {
      throw new Error('offline');
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(() => sendMetric({ action: 'panel-open', place: 'top', eventUid: EVENT.uid })).not.toThrow();
    expect(fetchMock).toHaveBeenCalledWith('/api/metrics', expect.objectContaining({ method: 'POST', keepalive: true }));
  });

  it('パネルを開いたときは、開いているページを場所にする', () => {
    window.history.pushState({}, '', '/groups/tech-mujin');
    sendEventPageMetric('panel-open', EVENT);
    window.history.pushState({}, '', '/');
    expect(sentBodies(beacon)).toEqual([{ a: 'panel-open', p: 'group', e: EVENT.uid }]);
  });
});

describe('sendSurfaceMetric・sendMenuMetric・sendFilterMetric', () => {
  let beacon: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    site.isProduction = true;
    beacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  function renderButton(surface?: 'card' | 'panel' | 'event'): HTMLElement {
    const root = document.createElement('div');
    if (surface) {
      Object.entries(metricSurfaceProps(surface, EVENT)).forEach(([name, value]) => root.setAttribute(name, value));
    }
    const button = document.createElement('button');
    root.append(button);
    document.body.append(root);
    return button;
  }

  it('押した要素を囲む面を場所にし、シェアは「面-方法」にする', () => {
    sendSurfaceMetric('mark', renderButton('card'));
    sendSurfaceMetric('share', renderButton('panel'), 'x');
    sendSurfaceMetric('map', renderButton('event'));
    expect(sentBodies(beacon)).toEqual([
      { a: 'mark', p: 'card', e: EVENT.uid },
      { a: 'share', p: 'panel-x', e: EVENT.uid },
      { a: 'map', p: 'event', e: EVENT.uid },
    ]);
  });

  it('面の印がないところ(受け取った名刺など)や、押せない面では送らない', () => {
    sendSurfaceMetric('mark', renderButton());
    sendSurfaceMetric('summary', renderButton('card'));
    sendSurfaceMetric('mark', null);
    expect(beacon).not.toHaveBeenCalled();
  });

  it('長押しメニューと絞り込みは、渡した場所で送る(絞り込みにはイベントを付けない)', () => {
    sendMenuMetric('mark', EVENT);
    sendMenuMetric('share', EVENT, 'native');
    sendFilterMetric('year', 'area');
    expect(sentBodies(beacon)).toEqual([
      { a: 'mark', p: 'menu', e: EVENT.uid },
      { a: 'share', p: 'menu-native', e: EVENT.uid },
      { a: 'filter', p: 'year-area' },
    ]);
  });

  // 最初のページの扱いは、モジュールの中に1回だけ残る。そのため、ここでは順に確かめる
  it('イベントのページの表示は、来かたを場所にして送る。直前のページで分けるのは、最初のページの最初の1回だけ', () => {
    const referrer = vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://x.com/');
    const navigation = vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' } as PerformanceNavigationTiming]);
    // 再読み込み・「戻る」で画面が開かれたときは、外から来たことにしない
    sendEventViewMetric(EVENT, true);
    navigation.mockReturnValue([{ type: 'navigate' } as PerformanceNavigationTiming]);
    sendEventViewMetric(EVENT, false);
    // 最初のページを離れたあとは、最初のページの印が付いていても(「戻る」で最初の画面に戻ったとき)サイトの中での移動
    endFirstPageForMetrics();
    sendEventViewMetric(EVENT, true);
    referrer.mockRestore();
    navigation.mockRestore();
    expect(sentBodies(beacon)).toEqual([
      { a: 'event-view', p: 'site', e: EVENT.uid },
      { a: 'event-view', p: 'site', e: EVENT.uid },
      { a: 'event-view', p: 'site', e: EVENT.uid },
    ]);
  });
});

describe('getEventViewSource', () => {
  const origin = window.location.origin;

  it('直前のページが、このサイトのブログパーツなら widget、ほかのページなら site', () => {
    expect(getEventViewSource(true, `${origin}/widget/calendar?embed=1`)).toBe('widget');
    expect(getEventViewSource(true, `${origin}/card/view#abc`)).toBe('site');
    expect(getEventViewSource(true, `${origin}/`)).toBe('site');
  });

  it('ほかのサイトから来たときや、直前のページが分からないときは external', () => {
    expect(getEventViewSource(true, 'https://x.com/')).toBe('external');
    expect(getEventViewSource(true, 'https://www.google.com/')).toBe('external');
    expect(getEventViewSource(true, '')).toBe('external');
    // 同じ名前のパスでも、ほかのサイトのものは widget にしない
    expect(getEventViewSource(true, 'https://example.com/widget/calendar')).toBe('external');
  });

  it('このサイトの中のブログパーツのプレビューから来たときは site', () => {
    expect(getEventViewSource(true, `${origin}${withWidgetPreviewMark('/widget/calendar')}`)).toBe('site');
    expect(getEventViewSource(true, `${origin}${withWidgetPreviewMark('/widget/events?limit=5')}`)).toBe('site');
    expect(withWidgetPreviewMark('/widget/events?limit=5')).toBe('/widget/events?limit=5&preview=1');
  });

  it('画面を読み込み直さずに移ってきたときは、直前のページにかかわらず site', () => {
    expect(getEventViewSource(false, 'https://x.com/')).toBe('site');
    expect(getEventViewSource(false, '')).toBe('site');
  });
});

describe('installOutboundLinkMetrics', () => {
  let beacon: ReturnType<typeof vi.fn>;
  let uninstall: () => void;

  beforeEach(() => {
    site.isProduction = true;
    beacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon });
    uninstall = installOutboundLinkMetrics();
  });

  afterEach(() => {
    uninstall();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('印の付いたリンクを押すと、面とリンクの名前、イベントを送る(リンクの中のアイコンを押しても)', () => {
    const anchor = renderLink('panel', 'button');
    anchor.querySelector('span')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(sentBodies(beacon)).toEqual([{ a: 'outbound', p: 'panel-button', e: EVENT.uid }]);
  });

  it('中クリックで開いたときも1回だけ数え、右クリックでは数えない', () => {
    const anchor = renderLink('card', 'direct');
    // 古いブラウザは、中クリックで auxclick に加えて click も送ってくる
    anchor.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 1 }));
    anchor.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }));
    expect(sentBodies(beacon)).toEqual([{ a: 'outbound', p: 'card-direct', e: EVENT.uid }]);
  });

  it('部品が伝播を止めても数える', () => {
    const anchor = renderLink();
    anchor.addEventListener('click', (e) => e.stopPropagation());
    anchor.click();
    expect(beacon).toHaveBeenCalledOnce();
  });

  it('印のないリンクや、面の外にあるリンクは数えない', () => {
    const plain = document.createElement('a');
    plain.href = '#plain';
    document.body.append(plain);
    plain.click();

    const orphan = document.createElement('a');
    orphan.setAttribute('data-metric-link', 'button');
    document.body.append(orphan);
    orphan.click();

    expect(beacon).not.toHaveBeenCalled();
  });
});
