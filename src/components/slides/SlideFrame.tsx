import type { MouseEvent, ReactNode } from 'react';
import icon from '../../assets/images/icon.png';
import { SITE_NAME_EMPHASIS, SITE_NAME_REST } from '../../utils/site';

type SlideFrameProps = {
  position: number;
  total: number;
  className?: string;
  // 切り替えで出ていく途中。見た目だけ残し、読み上げと操作の対象から外す。
  isLeaving?: boolean;
  // スライドの中のリンク(QR コードの枠)を開いたとき。中クリックで開いたときも含む。
  onOpenLink?: () => void;
  children: ReactNode;
};

// サイトのロゴ(アイコンと「Yamanashi Developer Hub」)。大きさと位置は className で決める。
export function SiteLogo({ className }: { className: string }) {
  return (
    <div className={className}>
      <img src={icon} alt={''} />
      <p><b>{SITE_NAME_EMPHASIS}</b>{SITE_NAME_REST}</p>
    </div>
  );
}

// 富士山の影絵(サイトのフッターの FujiBackdrop と同じ形)。スライドの右下に、文字より奥に置く。
const FUJI_PATH = 'M0,210 C110,192 190,140 246,66 L262,56 L276,60 L290,52 L304,57 L318,53 L338,64 C392,138 480,190 600,210 Z';
const SNOW_PATH = 'M230,40 L370,40 L370,84 L356,78 L346,98 L334,82 L322,104 L310,84 L298,100 L286,82 L272,104 L262,84 L250,96 L240,80 L230,88 Z';

export function FujiSilhouette() {
  return (
    <svg className={'slides-fuji'} viewBox={'0 0 600 210'} aria-hidden={true} focusable={'false'}>
      <defs>
        <clipPath id={'slides-fuji-mountain'}>
          <path d={FUJI_PATH} />
        </clipPath>
      </defs>
      <path className={'slides-fuji-mountain'} d={FUJI_PATH} />
      <path className={'slides-fuji-snow'} d={SNOW_PATH} clipPath={'url(#slides-fuji-mountain)'} />
    </svg>
  );
}

// どのスライドにも共通の外枠。右上のロゴと右下の富士山は、切り替えで動かさないよう SlideDeck に置く。
// サイト名はロゴに、URL は締めのスライドにあるので、下端には文字を置かない。ページ番号も出さない(一覧の「全N件」の横と、
// 1 件ずつの「これからのイベント」の横の点で位置は分かる。数の違う位置表示を 2 つ並べないため)。
// 読み上げ用の「n / total」は section の aria-label に残す。
export function SlideFrame({ position, total, className, isLeaving = false, onOpenLink, children }: SlideFrameProps) {
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (link) {
      onOpenLink?.();
      // 押したリンクにフォーカスを残さない(戻ってきたとき、キー操作がスライドに効くように)。
      if (link instanceof HTMLElement) {
        link.blur();
      }
    }
  };
  return (
    <section
      className={['slides-slide', className].filter(Boolean).join(' ')}
      onClick={handleClick}
      onAuxClick={(event) => {
        if (event.button === 1) {
          handleClick(event);
        }
      }}
      aria-roledescription={'スライド'}
      aria-label={`${position} / ${total}`}
      aria-hidden={isLeaving || undefined}
    >
      {children}
    </section>
  );
}

// 自動送りまでの残り時間。スライドが替わるたび(一時停止から戻ったときも)key を変えて
// 最初から伸ばし直す。一時停止中は出さない。
// isOnAccent は、水色の地(締めのスライド)の上に出すときに色を変えるため。
export function SlideProgress({ durationMs, isOnAccent = false }: { durationMs: number; isOnAccent?: boolean }) {
  return (
    <div
      className={['slides-progress', isOnAccent ? 'is-on-accent' : ''].filter(Boolean).join(' ')}
      style={{ animationDuration: `${durationMs}ms` }}
      aria-hidden={true}
    />
  );
}
