import { FiChevronLeft, FiChevronRight, FiMaximize, FiMinimize, FiMoon, FiPause, FiPlay, FiSun } from 'react-icons/fi';
import type { SlideTheme } from '../../utils/slides';

// ボタンに当てたカーソル(キーボードではフォーカス)で出す、名前と対応するキーの吹き出し。
// 読み上げにはボタンの aria-label を使うので、吹き出しは読み上げない。
function ControlTip({ label, keyName }: { label: string; keyName?: string }) {
  return (
    <span className={'slides-controls-tip'} aria-hidden={true}>
      {label}
      {keyName && <kbd>{keyName}</kbd>}
    </span>
  );
}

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
      // マウスで押したボタンには、フォーカスを残さない。残ると、その後のキー操作で
      // :focus-visible になり、バーとボタンの説明が投影画面に出たままになる。
      // キーボードで押したとき(detail が 0)は、続けて操作できるよう残す。
      onClick={(event) => {
        if (event.detail > 0 && event.target instanceof Element) {
          event.target.closest('button')?.blur();
        }
      }}
    >
      <button type={'button'} onClick={onPrev} aria-label={'前のスライド'}>
        <FiChevronLeft aria-hidden={true} />
        <ControlTip label={'前へ'} keyName={'←'} />
      </button>
      <button
        type={'button'}
        onClick={onTogglePause}
        aria-label={isPaused ? '自動送りを再開' : '自動送りを一時停止'}
      >
        {isPaused ? <FiPlay aria-hidden={true} /> : <FiPause aria-hidden={true} />}
        <ControlTip label={isPaused ? '再開' : '一時停止'} keyName={'Space'} />
      </button>
      <button type={'button'} onClick={onNext} aria-label={'次のスライド'}>
        <FiChevronRight aria-hidden={true} />
        <ControlTip label={'次へ'} keyName={'→'} />
      </button>
      <span className={'slides-controls-position'}>{`${position} / ${total}`}</span>
      {isPaused && <span className={'slides-controls-state'}>{'一時停止中'}</span>}
      {/* 押すと切り替わる先の表示を、アイコンと名前で示す */}
      <button
        type={'button'}
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'ライト表示に切り替え' : 'ダーク表示に切り替え'}
      >
        {theme === 'dark' ? <FiSun aria-hidden={true} /> : <FiMoon aria-hidden={true} />}
        <ControlTip label={theme === 'dark' ? 'ライト表示' : 'ダーク表示'} keyName={'T'} />
      </button>
      {isFullscreenSupported && (
        <button
          type={'button'}
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? '全画面を終了' : '全画面で表示'}
        >
          {isFullscreen ? <FiMinimize aria-hidden={true} /> : <FiMaximize aria-hidden={true} />}
          <ControlTip label={isFullscreen ? '全画面を終了' : '全画面'} keyName={'F'} />
        </button>
      )}
    </div>
  );
}
