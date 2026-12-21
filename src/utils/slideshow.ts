import { useCallback, useEffect, useReducer } from 'react';

// 最後に動いた向き。最後から先頭へ戻る自動送りも next。
export type SlideDirection = 'next' | 'prev';

type SlideshowState<S> = {
  // 表示中のスライド列。新しい列は周回の頭(先頭へ戻るとき)まで pending に置く。
  shown: S[];
  pending: S[] | null;
  index: number;
  // 何周目か。同じ番号のスライドでも、周回が変われば残り時間の表示をやり直すために使う。
  cycle: number;
  direction: SlideDirection;
  isPaused: boolean;
};

type SlideshowAction<S> =
  | { type: 'receive'; slides: S[] }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'togglePause' }
  | { type: 'pause' };

function initialState<S>(slides: S[]): SlideshowState<S> {
  return { shown: slides, pending: null, index: 0, cycle: 0, direction: 'next', isPaused: false };
}

export function slideshowReducer<S>(state: SlideshowState<S>, action: SlideshowAction<S>): SlideshowState<S> {
  switch (action.type) {
    case 'receive':
      // 何も表示していないとき(初回の取得)は、待たずにすぐ出す。
      if (state.shown.length === 0) {
        return { ...state, shown: action.slides, pending: null, index: 0 };
      }
      return { ...state, pending: action.slides };
    case 'next':
      if (state.index + 1 < state.shown.length) {
        return { ...state, index: state.index + 1, direction: 'next' };
      }
      // 最後まで来たら先頭へ戻る。表示中に内容が変わらないよう、新しい列はここで反映する。
      return {
        ...state,
        shown: state.pending ?? state.shown,
        pending: null,
        index: 0,
        cycle: state.cycle + 1,
        direction: 'next',
      };
    case 'prev':
      if (state.shown.length === 0) {
        return state;
      }
      return {
        ...state,
        index: state.index === 0 ? state.shown.length - 1 : state.index - 1,
        direction: 'prev',
      };
    case 'togglePause':
      return { ...state, isPaused: !state.isPaused };
    case 'pause':
      return state.isPaused ? state : { ...state, isPaused: true };
  }
}

function isSameSlides<S>(a: S[], b: S[]): boolean {
  return a.length === b.length && a.every((slide, i) => Object.is(slide, b[i]));
}

export type Slideshow<S> = {
  slides: S[];
  index: number;
  slide: S | undefined;
  cycle: number;
  direction: SlideDirection;
  isPaused: boolean;
  next: () => void;
  prev: () => void;
  togglePause: () => void;
  // 止めるだけ(止まっていればそのまま)。リンクを開いたときに使う。
  pause: () => void;
};

// slides は useMemo などで、内容が変わったときだけ作り直して渡すこと。
// 中身が同じ配列は無視するが、描画のたびに新しいスライドを作ると、受け取り直しが続く。
// 自動送りは intervalMs ごと。手動で移動したときは、そこから数え直す。
export function useSlideshow<S>(slides: S[], intervalMs: number): Slideshow<S> {
  const [state, dispatch] = useReducer(slideshowReducer<S>, slides, initialState<S>);

  useEffect(() => {
    if (!isSameSlides(slides, state.pending ?? state.shown)) {
      dispatch({ type: 'receive', slides });
    }
    // 渡された列が変わったときだけ受け取る。表示中・保留中の列の変化では受け取り直さない。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides]);

  useEffect(() => {
    if (state.isPaused || state.shown.length === 0) {
      return;
    }
    const timerId = window.setTimeout(() => dispatch({ type: 'next' }), intervalMs);
    return () => window.clearTimeout(timerId);
  }, [state.index, state.cycle, state.isPaused, state.shown.length, intervalMs]);

  const next = useCallback(() => dispatch({ type: 'next' }), []);
  const prev = useCallback(() => dispatch({ type: 'prev' }), []);
  const togglePause = useCallback(() => dispatch({ type: 'togglePause' }), []);
  const pause = useCallback(() => dispatch({ type: 'pause' }), []);

  return {
    slides: state.shown,
    index: state.index,
    slide: state.shown[state.index],
    cycle: state.cycle,
    direction: state.direction,
    isPaused: state.isPaused,
    next,
    prev,
    togglePause,
    pause,
  };
}
