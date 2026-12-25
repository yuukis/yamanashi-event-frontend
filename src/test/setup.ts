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
//
// そこで、コマを本物の setTimeout と、その時点の setTimeout(偽物ならそちら)の
// 両方に載せ、先に来たほうで1回だけ走らせる。
// - 偽のタイマーが捨てられても、本物のほうで走る
// - 時計ごと偽物にしたテストでは、framer-motion が偽の performance.now() で時間を
//   測るので、偽の時計を進めたときに偽のほうで走れば、アニメーションも進む
// framer-motion は読み込んだ時点の requestAnimationFrame を持つので、テストファイルが
// framer-motion を読み込むより前(この準備ファイル)で置き換える。
// 動きは src/test/animationFrame.test.tsx で確かめている。
type Timer = ReturnType<typeof setTimeout>;
type PendingFrame = { real: Timer; fake?: { timer: Timer; clear: typeof clearTimeout } };

const FRAME_MS = 1000 / 60;
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
const pendingFrames = new Map<number, PendingFrame>();
let lastFrameId = 0;

function cancelFrame(id: number): void {
  const frame = pendingFrames.get(id);
  if (!frame) {
    return;
  }
  pendingFrames.delete(id);
  realClearTimeout(frame.real);
  if (frame.fake) {
    try {
      frame.fake.clear(frame.fake.timer);
    } catch {
      // 偽の時計がもう片付けられていれば、そのタイマーも残っていない
    }
  }
}

window.requestAnimationFrame = (callback: FrameRequestCallback) => {
  lastFrameId += 1;
  const id = lastFrameId;
  const run = () => {
    if (!pendingFrames.has(id)) {
      return;
    }
    cancelFrame(id);
    // jsdom を片付けたあとに走ったときは何もしない
    if (typeof window !== 'undefined') {
      callback(performance.now());
    }
  };
  const frame: PendingFrame = { real: realSetTimeout(run, FRAME_MS) };
  if (globalThis.setTimeout !== realSetTimeout) {
    frame.fake = { timer: globalThis.setTimeout(run, FRAME_MS), clear: globalThis.clearTimeout };
  }
  pendingFrames.set(id, frame);
  return id;
};
window.cancelAnimationFrame = cancelFrame;

// 本物のタイマーは jsdom が片付けないので、頼まれたままのコマはファイルの終わりに
// 取り消す。残すと jsdom を片付けたあとに走り、requestAnimationFrame がないという
// エラーになる(テストは全部通っても、実行全体が失敗扱いになる)。
// テストごと(afterEach)には取り消さない。framer-motion はコマを頼んだまま待つので、
// 途中で取り消すと、直したかった「アニメーションが止まる」状態に戻る。
afterAll(() => {
  [...pendingFrames.keys()].forEach(cancelFrame);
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
