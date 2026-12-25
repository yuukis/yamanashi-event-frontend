import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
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
window.requestAnimationFrame = (callback: FrameRequestCallback) => (
  realSetTimeout(() => callback(performance.now()), 1000 / 60) as unknown as number
);
window.cancelAnimationFrame = (handle: number) => {
  realClearTimeout(handle);
};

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
