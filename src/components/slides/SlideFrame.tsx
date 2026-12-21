import { useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { getSlideTapAction } from '../../utils/slideTap';
import type { SlideTapAction } from '../../utils/slideTap';
import icon from '../../assets/images/icon.png';

type SlideFrameProps = {
  position: number;
  total: number;
  className?: string;
  // 右上のロゴ。締めのスライドは本文にロゴを大きく置くので出さない。
  showsLogo?: boolean;
  // スライドの中のリンク(QR コードの枠)を開いたとき。中クリックで開いたときも含む。
  onOpenLink?: () => void;
  // 画面のタップ(指やペン。マウスのクリックは含まない)。左の 3 分の 1 で prev、残りで next。
  onTap?: (action: SlideTapAction) => void;
  children: ReactNode;
};

// サイトのロゴ(アイコンと「Yamanashi Developer Hub」)。大きさと位置は className で決める。
export function SiteLogo({ className }: { className: string }) {
  return (
    <div className={className}>
      <img src={icon} alt={''} />
      <p><b>{'Yamanashi'}</b>{' Developer Hub'}</p>
    </div>
  );
}

// どのスライドにも共通の外枠。右上にロゴ、下端にサイトの URL とページ番号。
// サイト名はロゴにあるので、フッターでは重ねない。
export function SlideFrame({ position, total, className, showsLogo = true, onOpenLink, onTap, children }: SlideFrameProps) {
  // click には指かマウスかの区別がない(ブラウザによっては PointerEvent でない)ので、
  // 直前の pointerdown で覚えておく。
  const pointerTypeRef = useRef<string | null>(null);
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const tapAction = getSlideTapAction({
      clientX: event.clientX,
      left: rect.left,
      width: rect.width,
      pointerType: pointerTypeRef.current,
      target: event.target,
    });
    pointerTypeRef.current = null;
    if (tapAction) {
      onTap?.(tapAction);
      return;
    }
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
      onPointerDown={(event) => {
        pointerTypeRef.current = event.pointerType;
      }}
      onClick={handleClick}
      onAuxClick={(event) => {
        if (event.button === 1) {
          handleClick(event);
        }
      }}
      aria-roledescription={'スライド'}
      aria-label={`${position} / ${total}`}
    >
      {showsLogo && <SiteLogo className={'slides-logo'} />}
      {children}
      <div className={'slides-foot'}>
        <p>{'hub.yamanashi.dev'}</p>
        <p className={'slides-foot-page'}>{`${position} / ${total}`}</p>
      </div>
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
