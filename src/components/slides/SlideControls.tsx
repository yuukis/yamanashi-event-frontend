import { FiChevronLeft, FiChevronRight, FiMaximize, FiMinimize, FiMoon, FiPause, FiPlay, FiSun } from 'react-icons/fi';
import type { SlideTheme } from '../../utils/slides';

type SlideControlsProps = {
  isVisible: boolean;
  isPaused: boolean;
  isFullscreen: boolean;
  isFullscreenSupported: boolean;
  theme: SlideTheme;
  position: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onTogglePause: () => void;
  onToggleFullscreen: () => void;
  onToggleTheme: () => void;
};

// 操作バー。マウスを動かしたときだけ見せる(隠れている間も、キーボードでは操作できる)。
// キャンバスの外に置き、拡大縮小されない大きさで出す。
export function SlideControls({
  isVisible,
  isPaused,
  isFullscreen,
  isFullscreenSupported,
  theme,
  position,
  total,
  onPrev,
  onNext,
  onTogglePause,
  onToggleFullscreen,
  onToggleTheme,
}: SlideControlsProps) {
  return (
    <div
      className={['slides-controls', isVisible ? 'is-visible' : ''].filter(Boolean).join(' ')}
      role={'toolbar'}
      aria-label={'スライドの操作'}
    >
      <button type={'button'} onClick={onPrev} aria-label={'前のスライド'} title={'前のスライド(←)'}>
        <FiChevronLeft aria-hidden={true} />
      </button>
      <button
        type={'button'}
        onClick={onTogglePause}
        aria-label={isPaused ? '自動送りを再開' : '自動送りを一時停止'}
        title={isPaused ? '再開(Space)' : '一時停止(Space)'}
      >
        {isPaused ? <FiPlay aria-hidden={true} /> : <FiPause aria-hidden={true} />}
      </button>
      <button type={'button'} onClick={onNext} aria-label={'次のスライド'} title={'次のスライド(→)'}>
        <FiChevronRight aria-hidden={true} />
      </button>
      <span className={'slides-controls-position'}>{`${position} / ${total}`}</span>
      {isPaused && <span className={'slides-controls-state'}>{'一時停止中'}</span>}
      {/* 押すと切り替わる先の表示を、アイコンと名前で示す */}
      <button
        type={'button'}
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'ライト表示に切り替え' : 'ダーク表示に切り替え'}
        title={theme === 'dark' ? 'ライト表示に切り替え' : 'ダーク表示に切り替え'}
      >
        {theme === 'dark' ? <FiSun aria-hidden={true} /> : <FiMoon aria-hidden={true} />}
      </button>
      {isFullscreenSupported && (
        <button
          type={'button'}
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? '全画面を終了' : '全画面で表示'}
          title={isFullscreen ? '全画面を終了(F)' : '全画面で表示(F)'}
        >
          {isFullscreen ? <FiMinimize aria-hidden={true} /> : <FiMaximize aria-hidden={true} />}
        </button>
      )}
    </div>
  );
}
