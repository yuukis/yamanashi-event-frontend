import { keyframes } from '@emotion/react';

// 「開催中」を示す点の明滅。ヘッダーとイベントのカードで共用する。
export const ongoingDotPulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(1.2); }
`;
