import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { SlideTheme } from '../../utils/slides';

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
};

// 1920×1080 のキャンバスを、縦横比を保ったままウィンドウに収まる大きさで中央に置く。
// 余った部分(16:9 でない画面の上下や左右)は背景色のまま。
export function SlideStage({ children, overlay, hidesCursor = false, theme = 'dark' }: SlideStageProps) {
  const scale = useStageScale();
  return (
    <div className={['slides-root', theme === 'light' ? 'is-light' : '', hidesCursor ? 'hides-cursor' : ''].filter(Boolean).join(' ')}>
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
