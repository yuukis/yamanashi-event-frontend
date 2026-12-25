import { useState } from 'react';
import { Box, IconButton, forwardRef, type IconButtonProps } from '@chakra-ui/react';
import { Star, StarFill } from '@chakra-icons/bootstrap';
import { PRESS_TRANSITION, REDUCED_MOTION, markPop } from '../utils/animations';

type MarkButtonProps = Omit<IconButtonProps, 'aria-label' | 'icon' | 'onClick'> & {
  isMarked: boolean;
  label: string;
  onToggle: () => void;
};

// 「行きたい」「気になる」の星。カードと詳細パネルで共通。
export const MarkButton = forwardRef<MarkButtonProps, 'button'>(function MarkButton({ isMarked, label, onToggle, variant, ...rest }, ref) {
  // 印を付けた直後だけ弾ませる。開いたときから付いている印は動かさない。
  const [isPopping, setIsPopping] = useState(false);

  return (
    <IconButton ref={ref}
                aria-label={label}
                aria-pressed={isMarked}
                icon={(
                  <Box as={'span'}
                       display={'inline-flex'}
                       animation={isPopping && isMarked ? `${markPop} 380ms ease-out` : undefined}
                       sx={{ [REDUCED_MOTION]: { animation: 'none' } }}
                       onAnimationEnd={() => setIsPopping(false)}
                       >
                    {isMarked ? <StarFill /> : <Star />}
                  </Box>
                )}
                variant={isMarked ? 'solid' : variant}
                // 主ボタン(ピル型)と並ぶため、星も丸くする
                borderRadius={'full'}
                colorScheme={isMarked ? 'yellow' : 'gray'}
                color={isMarked ? undefined : 'fg.muted'}
                transition={`${PRESS_TRANSITION}, background-color 150ms ease-out`}
                sx={{ '&:active': { transform: 'scale(0.88)' }, [REDUCED_MOTION]: { '&:active': { transform: 'none' } } }}
                onClick={() => {
                  setIsPopping(!isMarked);
                  onToggle();
                }}
                {...rest}
                />
  );
});
