import { keyframes } from '@emotion/react';

// 「開催中」を示す点の明滅。ヘッダーとイベントのカードで共用する。
export const ongoingDotPulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(1.2); }
`;

// 星に印を付けたとき、弾むように見せる。
export const markPop = keyframes`
  0% { transform: scale(0.6) rotate(-20deg); }
  55% { transform: scale(1.35) rotate(8deg); }
  100% { transform: scale(1) rotate(0); }
`;

// 詳細パネルを開いたとき(滑り込む)と、開いたまま別のイベントに切り替えたとき。
export const panelSlideIn = keyframes`
  from { transform: translateX(3rem); opacity: 0; }
`;
export const panelSwitch = keyframes`
  from { opacity: 0.35; }
`;

export const REDUCED_MOTION = '@media (prefers-reduced-motion: reduce)';

// 押すとわずかに沈み、離すと弾んで戻る。
export const PRESS_TRANSITION = 'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)';
