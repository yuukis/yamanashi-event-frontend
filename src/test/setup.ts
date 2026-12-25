import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom の requestAnimationFrame は、フレームを回すのにその時点のグローバルの
// setTimeout を使う。あるテストが vi.useFakeTimers() で setTimeout を偽物にして
// いる間にフレームが頼まれると、偽のタイマーに載ったまま useRealTimers() で
// 捨てられる。jsdom はそのフレームを待ち続けて次を頼まなくなり、同じファイルの
// 以降のテストでは framer-motion のアニメーション(Chakra UI のシートの開け閉め
// など)が止まったままになる。負荷で頼むタイミングがずれたときだけ起き、
// 「閉じた」ことを確かめるテストがまとめて落ちていた。
// そこで、偽物にされる前の本物の setTimeout でフレームを回す。framer-motion は
// 読み込んだ時点の requestAnimationFrame を持つので、テストファイルが
// framer-motion を読み込むより前(この準備ファイル)で置き換える。
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
// 本物のタイマーは jsdom が片付けないので、頼まれたままのコマを覚えておき、ファイルの
// 終わりに取り消す。残すと jsdom を片付けたあとに走り、requestAnimationFrame が
// ないというエラーになる(テストは全部通っても、実行全体が失敗扱いになる)。
// テストごと(afterEach)には取り消さない。framer-motion はコマを頼んだまま待つので、
// 途中で取り消すと、直したかった「アニメーションが止まる」状態に戻る。
const pendingFrames = new Set<ReturnType<typeof setTimeout>>();
window.requestAnimationFrame = (callback: FrameRequestCallback) => {
  const handle = realSetTimeout(() => {
    pendingFrames.delete(handle);
    if (typeof window !== 'undefined') {
      callback(performance.now());
    }
  }, 1000 / 60);
  pendingFrames.add(handle);
  return handle as unknown as number;
};
window.cancelAnimationFrame = (handle: number) => {
  const timer = handle as unknown as ReturnType<typeof setTimeout>;
  pendingFrames.delete(timer);
  realClearTimeout(timer);
};
afterAll(() => {
  pendingFrames.forEach((handle) => realClearTimeout(handle));
  pendingFrames.clear();
});

// @testing-library/react only auto-registers cleanup when `afterEach` is a
// global; this project doesn't enable vitest's `globals` option, so wire it
// up explicitly to avoid DOM leaking between tests.
afterEach(() => {
  cleanup();
});

// jsdom does not implement scrollTo on elements; Chakra UI's Menu calls it
// on open to scroll the active item into view.
if (!window.HTMLElement.prototype.scrollTo) {
  window.HTMLElement.prototype.scrollTo = () => {};
}

// jsdom's window.scrollTo exists but only logs "not implemented"; Chakra
// UI's Modal calls it as part of its focus-trap/scroll-lock handling.
window.scrollTo = () => {};

// jsdom does not implement matchMedia; Chakra UI's useMediaQuery depends on it.
if (!window.matchMedia) {
  window.matchMedia = () => ({
    matches: false,
    media: '',
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;
}

// jsdom does not implement ResizeObserver; GroupSelector uses it to
// re-measure its scroll row when it becomes visible again (e.g. switching
// back to a tab whose panel was previously hidden with a width of 0).
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

if (!navigator.clipboard) {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: () => Promise.resolve() },
    configurable: true,
  });
}
