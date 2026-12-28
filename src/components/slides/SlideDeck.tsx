import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Slide } from '../../utils/slides';
import type { SlideDirection } from '../../utils/slideshow';
import { FujiSilhouette, SiteLogo, SlideFrame } from './SlideFrame';
import { SHOW_FUJI } from '../../utils/site';

export type SlideView = {
  // スライドを見分ける値。変わったら切り替える。
  key: string;
  slide: Slide;
  position: number;
  total: number;
};

type Transition = {
  view: SlideView;
  // 出ていく途中のスライド。消え終わったら外す。
  leaving: SlideView | null;
  // 最初の 1 枚は、どこからも動いてこないので null
  direction: SlideDirection | null;
  // 1 件ずつのスライドどうし、または一覧のページどうしか。見出しは動かさず、点だけを滑らせる。
  keepsHead: boolean;
};

// slides.css の .is-leaving の動き(0.22 秒)が終わってから外す。
const LEAVE_MS = 300;

function useSlideTransition(view: SlideView, direction: SlideDirection): Transition {
  const [transition, setTransition] = useState<Transition>({ view, leaving: null, direction: null, keepsHead: false });

  // 前のスライドが一瞬でも消えないよう、effect ではなく描画中に切り替える。
  let current = transition;
  if (transition.view.key !== view.key) {
    current = {
      view,
      leaving: transition.view,
      direction,
      keepsHead: transition.view.slide.kind === view.slide.kind && (view.slide.kind === 'event' || view.slide.kind === 'list'),
    };
    setTransition(current);
  }

  const { leaving } = current;
  useEffect(() => {
    if (!leaving) {
      return;
    }
    const timerId = window.setTimeout(() => {
      setTransition((previous) => (previous.leaving === leaving ? { ...previous, leaving: null } : previous));
    }, LEAVE_MS);
    return () => window.clearTimeout(timerId);
  }, [leaving]);

  return current;
}

type SlideDeckProps = {
  view: SlideView;
  direction: SlideDirection;
  onOpenLink?: () => void;
  renderSlide: (slide: Slide) => ReactNode;
};

// 動かない土台(締めの水色の地、富士山、右上のロゴ)の上で、スライドの中身だけを入れ替える。
// 進むときは左へ、戻るときは右へ少し送る。締めでは、富士山のうしろから水色を広げる(日の出)。
export function SlideDeck({ view, direction, onOpenLink, renderSlide }: SlideDeckProps) {
  const transition = useSlideTransition(view, direction);
  const isClosing = view.slide.kind === 'closing';
  const motionClass = transition.direction && [
    transition.direction === 'next' ? 'to-next' : 'to-prev',
    transition.keepsHead ? 'keeps-head' : '',
  ].filter(Boolean).join(' ');

  const layers = [
    ...(transition.leaving ? [{ view: transition.leaving, isLeaving: true }] : []),
    { view, isLeaving: false },
  ];

  return (
    <div className={['slides-deck', isClosing ? 'is-on-sky' : ''].filter(Boolean).join(' ')}>
      <div className={'slides-sky'} aria-hidden={true} />
      {SHOW_FUJI && <FujiSilhouette />}
      {/* 締めは本文にロゴを大きく置くので、右上のロゴは隠す */}
      <div className={'slides-logo-layer'} aria-hidden={isClosing}>
        <SiteLogo className={'slides-logo'} />
      </div>
      {/* key をそろえ、出ていくスライドの DOM(読み込んだ画像など)をそのまま使う */}
      {layers.map((layer) => (
        <SlideFrame
          key={layer.view.key}
          position={layer.view.position}
          total={layer.view.total}
          className={[
            `is-${layer.view.slide.kind}`,
            motionClass ? `${layer.isLeaving ? 'is-leaving' : 'is-entering'} ${motionClass}` : '',
          ].filter(Boolean).join(' ')}
          isLeaving={layer.isLeaving}
          onOpenLink={onOpenLink}
        >
          {renderSlide(layer.view.slide)}
        </SlideFrame>
      ))}
    </div>
  );
}
