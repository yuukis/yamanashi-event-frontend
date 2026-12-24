import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 戻ってきたときの復元は読み込み時に一度だけ行うため、モジュールを読み込み直す
async function loadStore(state: unknown = { idx: 3 }) {
  window.history.replaceState(state, '');
  vi.resetModules();
  return import('./eventDetailStore');
}
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('eventDetailStore', () => {
  let backSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '');
  });

  it('同じイベントのカードが別の一覧へ移っても閉じず、新しいカードだけがパネルを描く', async () => {
    const store = await loadStore();
    const [oldCard, newCard] = [Symbol('old'), Symbol('new')];
    const unregisterOld = store.registerEventCard('a', oldCard);
    store.openEventDetail('a');
    store.registerEventCard('a', newCard);
    expect([oldCard, newCard].map((token) => store.isEventDetailOpenOn('a', token))).toEqual([false, true]);
    expect(store.isEventDetailSwitched()).toBe(true);

    unregisterOld();
    await flush();
    expect(store.isEventDetailOpenOn('a', newCard)).toBe(true);
    expect(backSpy).not.toHaveBeenCalled();
  });

  it('カードが画面になければ開かず、あとでカードが現れても開かない', async () => {
    const store = await loadStore();
    expect(store.openEventDetail('a')).toBe(false);
    const token = Symbol('a');
    store.registerEventCard('a', token);
    expect(store.isEventDetailOpenOn('a', token)).toBe(false);
  });

  it('カードがすべてなくなったら閉じる', async () => {
    const store = await loadStore();
    const unregister = store.registerEventCard('a', Symbol('a'));
    store.openEventDetail('a');
    unregister();
    await flush();
    expect(store.getOpenEventDetailUid()).toBeNull();
  });

  it('戻ってきたときカードがあれば開いたままにし、なければ忘れて、あとでカードが現れても開かない', async () => {
    let store = await loadStore({ idx: 3, eventDetailUid: 'a' });
    const token = Symbol('a');
    store.registerEventCard('a', token);
    store.forgetEventDetailWithoutCard();
    expect(store.isEventDetailOpenOn('a', token)).toBe(true);

    store = await loadStore({ idx: 3, eventDetailUid: 'a' });
    store.forgetEventDetailWithoutCard();
    store.registerEventCard('a', token);
    expect(store.isEventDetailOpenOn('a', token)).toBe(false);
    expect(window.history.state).toMatchObject({ idx: 3 });
    expect(window.history.state.eventDetailUid).toBeUndefined();
  });

  it('シートでは履歴を1つだけ積み、横のパネルに変わったら印を消す', async () => {
    const store = await loadStore();
    const length = window.history.length;
    store.syncEventDetailHistory('a', true);
    store.syncEventDetailHistory('a', true);
    expect(window.history.length).toBe(length + 1);
    expect(window.history.state).toMatchObject({ idx: 3, eventDetailUid: 'a' });

    store.syncEventDetailHistory('a', false);
    expect(window.history.state.eventDetailUid).toBeUndefined();
    store.registerEventCard('a', Symbol('a'));
    store.openEventDetail('a');
    store.closeEventDetail('a');
    expect(backSpy).not.toHaveBeenCalled();
  });
});
