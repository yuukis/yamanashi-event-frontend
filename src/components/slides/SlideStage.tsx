import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import type { SlideTheme } from '../../utils/slides';
import { getSlideTapAction } from '../../utils/slideTap';
import type { SlideTapAction } from '../../utils/slideTap';
import { SHOW_FUJI } from '../../utils/site';

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;

function getStageScale(width: number, height: number): number {
  return Math.min(width / CANVAS_WIDTH, height / CANVAS_HEIGHT);
}

function useStageScale(): number {
  const [scale, setScale] = useState(() => getStageScale(window.innerWidth, window.innerHeight));

  useEffect(() => {
    const handleResize = () => setScale(getStageScale(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return scale;
}

type SlideStageProps = {
  children: ReactNode;
  // キャンバスの外(拡大縮小しない層)に重ねるもの。操作バーなど。
  overlay?: ReactNode;
  // マウスを止めている間はカーソルを隠す
  hidesCursor?: boolean;
  theme?: SlideTheme;
  // 画面のタップ(指やペン。マウスのクリックは含まない)。左の 3 分の 1 で prev、残りで next。
  // スライドの周りの余白(16:9 でない画面の上下や左右)も含め、画面全体で受ける。
  // 縦向きのタブレットでは、余白が画面の半分以上を占めるため。
  onTap?: (action: SlideTapAction) => void;
};

// 1920×1080 のキャンバスを、縦横比を保ったままウィンドウに収まる大きさで中央に置く。
// 余った部分(16:9 でない画面の上下や左右)は背景色のまま。ただし下の余白は富士山と同じ色で塗り、
// 16:9 より縦長の画面(16:10 のノート PC や 4:3 のプロジェクター)で富士山が宙に浮いて見えないようにする。
export function SlideStage({ children, overlay, hidesCursor = false, theme = 'dark', onTap }: SlideStageProps) {
  const scale = useStageScale();
  // click には指かマウスかの区別がない(ブラウザによっては PointerEvent でない)ので、
  // 直前の pointerdown で覚えておく。
  const pointerTypeRef = useRef<string | null>(null);
  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const action = getSlideTapAction({
      clientX: event.clientX,
      left: rect.left,
      width: rect.width,
      pointerType: pointerTypeRef.current,
      target: event.target,
    });
    pointerTypeRef.current = null;
    if (action) {
      onTap?.(action);
    }
  };
  return (
    <div
      className={['slides-root', theme === 'light' ? 'is-light' : '', hidesCursor ? 'hides-cursor' : ''].filter(Boolean).join(' ')}
      onPointerDown={onTap ? (event) => { pointerTypeRef.current = event.pointerType; } : undefined}
      onClick={onTap ? handleClick : undefined}
      style={{ '--slides-scale': scale } as CSSProperties}
    >
      {/* キャンバスより先に置き、キャンバスの下に敷く */}
      {SHOW_FUJI && <div className={'slides-fuji-base'} aria-hidden={true} />}
      <div
        className={'slides-canvas'}
        style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        {children}
      </div>
      {overlay}
    </div>
  );
}
