import { IconButton } from '@chakra-ui/react';
import { ChevronLeftIcon, ChevronRightIcon } from '@chakra-ui/icons';

type MonthStepButtonProps = {
  direction: 'prev' | 'next';
  isDisabled: boolean;
  onStep: () => void;
  variant?: 'ghost' | 'outline';
};

// カレンダーの前月・次月ボタン。端の月では disabled 属性ではなく
// aria-disabled にする。押した直後に端へ着いてボタンが disabled になると、
// ブラウザがフォーカスを body へ外し、ポップオーバー(closeOnBlur)が閉じたり
// キーボード操作の位置が失われたりするため。見た目は Chakra の _disabled
// スタイルが aria-disabled にも効くので disabled と同じになる。
export function MonthStepButton({ direction, isDisabled, onStep, variant = 'outline' }: MonthStepButtonProps) {
  return (
    <IconButton aria-label={direction === 'prev' ? '前月を表示' : '次月を表示'}
                aria-disabled={isDisabled || undefined}
                icon={direction === 'prev' ? <ChevronLeftIcon /> : <ChevronRightIcon />}
                size={'xs'}
                variant={variant}
                // ghost は淡い地の囲みに置くので、地の上でも見える半透明の色にする
                {...(variant === 'ghost' ? {
                  _hover: { bg: 'bg.ghostHover', _disabled: { bg: 'transparent' } },
                  _active: { bg: 'bg.ghostActive', _disabled: { bg: 'transparent' } },
                } : {})}
                onClick={isDisabled ? undefined : onStep}
                />
  );
}
