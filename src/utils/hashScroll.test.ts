import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { jumpToAnchor, jumpToAnchorInPage, scrollToCurrentHash, EVENT_CARD_HIGHLIGHT_EVENT, ANCHOR_NOT_RENDERED_EVENT } from './hashScroll';

describe('scrollToCurrentHash', () => {
  beforeEach(() => {
    window.location.hash = '';
    vi.useFakeTimers();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does nothing when there is no hash', () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    scrollToCurrentHash();

    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('does nothing when no element matches the hash', () => {
    window.location.hash = '#missing';
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    scrollToCurrentHash();

    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('scrolls to and reveals the target element when it exists', () => {
    const target = document.createElement('div');
    target.id = 'event-20260105';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);
    window.location.hash = '#event-20260105';

    const dispatchedTypes: string[] = [];
    vi.spyOn(window, 'dispatchEvent').mockImplementation((event) => {
      dispatchedTypes.push(event.type);
      return true;
    });

    scrollToCurrentHash();

    expect(target.scrollIntoView).toHaveBeenCalled();
    // called once synchronously, once via the (mocked, synchronous) rAF
    expect(dispatchedTypes.filter((t) => t === 'site-header-show')).toHaveLength(2);

    vi.advanceTimersByTime(120);
    expect(dispatchedTypes.filter((t) => t === 'site-header-show')).toHaveLength(3);

    document.body.removeChild(target);
  });

  it('decodes percent-encoded hashes before looking up the element', () => {
    const target = document.createElement('div');
    target.id = 'イベント';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);
    window.location.hash = `#${encodeURIComponent('イベント')}`;

    scrollToCurrentHash();

    expect(target.scrollIntoView).toHaveBeenCalled();

    document.body.removeChild(target);
  });

  it('dispatches a highlight event on the closest [data-event-card] ancestor when jumping to an event anchor', () => {
    const card = document.createElement('div');
    card.setAttribute('data-event-card', '');
    const target = document.createElement('div');
    target.id = 'event-abc123';
    target.scrollIntoView = vi.fn();
    card.appendChild(target);
    document.body.appendChild(card);
    window.location.hash = '#event-abc123';

    const highlightListener = vi.fn();
    card.addEventListener(EVENT_CARD_HIGHLIGHT_EVENT, highlightListener);

    scrollToCurrentHash();

    expect(highlightListener).toHaveBeenCalledTimes(1);

    document.body.removeChild(card);
  });

  it('dispatches a highlight event on every card sharing the same date when jumping to a date anchor', () => {
    const firstCard = document.createElement('div');
    firstCard.setAttribute('data-event-card', '');
    firstCard.setAttribute('data-event-date', '20260105');
    firstCard.id = 'date-20260105';
    firstCard.scrollIntoView = vi.fn();
    document.body.appendChild(firstCard);

    const secondCard = document.createElement('div');
    secondCard.setAttribute('data-event-card', '');
    secondCard.setAttribute('data-event-date', '20260105');
    document.body.appendChild(secondCard);

    const otherDateCard = document.createElement('div');
    otherDateCard.setAttribute('data-event-card', '');
    otherDateCard.setAttribute('data-event-date', '20260106');
    document.body.appendChild(otherDateCard);

    window.location.hash = '#date-20260105';

    const firstListener = vi.fn();
    const secondListener = vi.fn();
    const otherDateListener = vi.fn();
    firstCard.addEventListener(EVENT_CARD_HIGHLIGHT_EVENT, firstListener);
    secondCard.addEventListener(EVENT_CARD_HIGHLIGHT_EVENT, secondListener);
    otherDateCard.addEventListener(EVENT_CARD_HIGHLIGHT_EVENT, otherDateListener);

    scrollToCurrentHash();

    expect(firstListener).toHaveBeenCalledTimes(1);
    expect(secondListener).toHaveBeenCalledTimes(1);
    expect(otherDateListener).not.toHaveBeenCalled();

    document.body.removeChild(firstCard);
    document.body.removeChild(secondCard);
    document.body.removeChild(otherDateCard);
  });

  it('does not throw and does not highlight when the date anchor is not a well-formed YYYYMMDD value', () => {
    const target = document.createElement('div');
    target.id = 'date-"]';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);
    window.location.hash = `#${encodeURIComponent('date-"]')}`;

    const highlightListener = vi.fn();
    target.addEventListener(EVENT_CARD_HIGHLIGHT_EVENT, highlightListener);

    expect(() => scrollToCurrentHash()).not.toThrow();
    expect(target.scrollIntoView).toHaveBeenCalled();
    expect(highlightListener).not.toHaveBeenCalled();

    document.body.removeChild(target);
  });
});

describe('jumpToAnchor', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
    window.location.hash = '';
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    window.history.pushState({}, '', '/');
  });

  it('sets the hash and scrolls when already on "/"', () => {
    const target = document.createElement('div');
    target.id = 'event-item-e1';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);

    jumpToAnchor('event-item-e1');

    expect(window.location.hash).toBe('#event-item-e1');
    expect(target.scrollIntoView).toHaveBeenCalled();

    document.body.removeChild(target);
  });

  it('asks the page to render the target when the anchor is not in the DOM yet on "/"', () => {
    const listener = vi.fn();
    window.addEventListener(ANCHOR_NOT_RENDERED_EVENT, listener);

    jumpToAnchor('date-20260105');

    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0][0] as CustomEvent<string>).detail).toBe('date-20260105');
    window.removeEventListener(ANCHOR_NOT_RENDERED_EVENT, listener);
  });

  it('does not ask for rendering when the anchor already exists', () => {
    const listener = vi.fn();
    window.addEventListener(ANCHOR_NOT_RENDERED_EVENT, listener);
    const target = document.createElement('div');
    target.id = 'date-20260106';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);

    jumpToAnchor('date-20260106');

    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener(ANCHOR_NOT_RENDERED_EVENT, listener);
    document.body.removeChild(target);
  });

  it('encodes the anchor id when setting the hash', () => {
    jumpToAnchor('event-item-イベント');

    expect(window.location.hash).toBe(`#${encodeURIComponent('event-item-イベント')}`);
  });

  it('does not push a new history entry when already on "/"', () => {
    const lengthBefore = window.history.length;

    jumpToAnchor('event-item-e1');

    expect(window.history.length).toBe(lengthBefore);
  });

  it('preserves the existing history.state (e.g. React Router bookkeeping) instead of clobbering it', () => {
    window.history.replaceState({ idx: 3, key: 'abc' }, '', '/');
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');

    jumpToAnchor('event-item-e1');

    expect(replaceStateSpy).toHaveBeenCalledWith({ idx: 3, key: 'abc' }, '', '#event-item-e1');

    replaceStateSpy.mockRestore();
  });

  it('navigates to "/" with the encoded anchor when not already on "/"', () => {
    window.history.pushState({}, '', '/2026');
    const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    jumpToAnchor('event-item-e1');

    expect(windowOpenSpy).toHaveBeenCalledWith('/#event-item-e1', '_self');

    windowOpenSpy.mockRestore();
  });
});

describe('jumpToAnchorInPage', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/events/2025');
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    window.history.pushState({}, '', '/');
  });

  it('stays on the current page, sets the hash and scrolls to the target', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const target = document.createElement('div');
    target.id = 'date-20250315';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);
    const lengthBefore = window.history.length;

    jumpToAnchorInPage('date-20250315');

    expect(window.location.pathname).toBe('/events/2025');
    expect(window.location.hash).toBe('#date-20250315');
    expect(window.history.length).toBe(lengthBefore);
    expect(target.scrollIntoView).toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();

    document.body.removeChild(target);
  });
});

describe('共有リンクで開いたとき', () => {
  const ID = 'event-shared';
  let card: HTMLElement;
  let opened: number;

  // 開いたときの URL は読み込み時に一度だけ見るため、モジュールを読み込み直す
  async function visit({ referrer = '', type = 'navigate' } = {}) {
    window.history.pushState({}, '', `/#${ID}`);
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
    const original = performance.getEntriesByType;
    performance.getEntriesByType = (() => [{ type }]) as unknown as typeof performance.getEntriesByType;
    vi.resetModules();
    const loaded = await import('./hashScroll');
    performance.getEntriesByType = original;
    return loaded.scrollToCurrentHash;
  }

  beforeEach(() => {
    opened = 0;
    card = document.createElement('div');
    card.setAttribute('data-event-card', '');
    card.innerHTML = `<div id="${ID}"></div>`;
    card.firstElementChild!.scrollIntoView = vi.fn();
    card.addEventListener('event-card-open', () => { opened += 1; });
  });

  afterEach(() => {
    card.remove();
    vi.restoreAllMocks();
    window.history.pushState({}, '', '/');
  });

  it('カードに詳細を開くよう一度だけ伝える', async () => {
    document.body.appendChild(card);
    const scroll = await visit({ referrer: 'https://t.co/' });
    scroll();
    scroll();
    expect(opened).toBe(1);
  });

  it.each([
    ['サイト内のカレンダーや通知から来たとき', { referrer: `${window.location.origin}/groups` }],
    ['再読み込みしたとき', { type: 'reload' }],
    ['「戻る」で戻ったとき', { type: 'back_forward' }],
  ])('%s は開かない', async (_label, visitOptions) => {
    document.body.appendChild(card);
    (await visit(visitOptions))();
    expect(opened).toBe(0);
  });

  it('畳まれていて見つからないときは、一覧を開くよう一度だけ頼み、描画されたら開く', async () => {
    const requested: string[] = [];
    const listener = (e: Event) => requested.push((e as CustomEvent<string>).detail);
    window.addEventListener('anchor-not-rendered', listener);
    const scroll = await visit();
    scroll();
    scroll();
    expect(requested).toEqual([ID]);
    document.body.appendChild(card);
    scroll();
    expect(opened).toBe(1);
    window.removeEventListener('anchor-not-rendered', listener);
  });
});
