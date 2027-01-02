import { useState, type CSSProperties } from 'react';
import { Box, IconButton, forwardRef, type IconButtonProps } from '@chakra-ui/react';
import { Star, StarFill } from '@chakra-icons/bootstrap';
import { PRESS_TRANSITION, REDUCED_MOTION, markPop, markRing, markSpark } from '../utils/animations';
import { notifyEventMarked } from '../utils/markFeedback';
import { sendSurfaceMetric } from '../utils/metrics';

type MarkButtonProps = Omit<IconButtonProps, 'aria-label' | 'icon'> & {
  isMarked: boolean;
  // 読み上げの名前。付いているかどうかは aria-pressed で伝わるので、状態で変えない
  label?: string;
  onToggle: () => void;
};

// 飛ぶ粒。角度を少しずつずらし、距離と色を交互に変えて、はじけた感じを出す。
const SPARKS = Array.from({ length: 8 }, (_, i) => ({
  angle: `${i * 45 + 22}deg`,
  distance: i % 2 === 0 ? '1.35rem' : '1rem',
  color: i % 2 === 0 ? 'yellow.400' : 'orange.300',
  size: i % 2 === 0 ? '5px' : '4px',
}));

function MarkBurst({ onEnd }: { onEnd: () => void }) {
  return (
    <Box as={'span'}
         aria-hidden
         position={'absolute'}
         inset={0}
         pointerEvents={'none'}
         sx={{ [REDUCED_MOTION]: { display: 'none' } }}
         >
      <Box as={'span'}
           position={'absolute'}
           inset={0}
           borderRadius={'full'}
           borderStyle={'solid'}
           borderColor={'yellow.400'}
           opacity={0}
           animation={`${markRing} 480ms cubic-bezier(0.2, 0.7, 0.3, 1) forwards`}
           onAnimationEnd={onEnd}
           />
      {SPARKS.map(({ angle, distance, color, size }) => (
        <Box key={angle}
             as={'span'}
             position={'absolute'}
             top={'50%'}
             left={'50%'}
             boxSize={size}
             mt={`calc(${size} / -2)`}
             ml={`calc(${size} / -2)`}
             borderRadius={'full'}
             bg={color}
             opacity={0}
             style={{ '--spark-angle': angle, '--spark-distance': distance } as CSSProperties}
             animation={`${markSpark} 440ms cubic-bezier(0.15, 0.8, 0.3, 1) 60ms forwards`}
             />
      ))}
    </Box>
  );
}

// 気になるイベントに付ける星。カード・詳細パネル・受け取った名刺で共通。
export const MarkButton = forwardRef<MarkButtonProps, 'button'>(function MarkButton({ isMarked, label = '星', onToggle, onClick, variant, ...rest }, ref) {
  // 印を付けた直後だけ弾ませる。開いたときから付いている印は動かさない。
  // 続けて押したときも最初から動かし直すため、回数を key にする。
  const [popCount, setPopCount] = useState(0);
  const [isPopping, setIsPopping] = useState(false);
  const isCelebrating = isPopping && isMarked;

  return (
    <IconButton ref={ref}
                aria-label={label}
                aria-pressed={isMarked}
                variant={isMarked ? 'solid' : variant}
                // 主ボタン(ピル型)と並ぶため、星も丸くする
                borderRadius={'full'}
                colorScheme={isMarked ? 'yellow' : 'gray'}
                color={isMarked ? undefined : 'fg.muted'}
                overflow={'visible'}
                transition={`${PRESS_TRANSITION}, background-color 150ms ease-out`}
                sx={{ '&:active': { transform: 'scale(0.88)' }, [REDUCED_MOTION]: { '&:active': { transform: 'none' } } }}
                // Tooltip で直接包むと、Tooltip が渡す onClick も届く。上書きせず、星の切り替えと一緒に呼ぶ
                // (包むための span が要らないので、Tab の止まり先が増えず、説明もボタンに付く)
                onClick={(event) => {
                  if (!isMarked) {
                    setPopCount((count) => count + 1);
                    notifyEventMarked();
                    sendSurfaceMetric('mark', event.currentTarget);
                  }
                  setIsPopping(!isMarked);
                  onToggle();
                  onClick?.(event);
                }}
                {...rest}
                >
      {/* IconButton は中身に aria-hidden を付け直すので、要素ひとつで包む */}
      <Box as={'span'} display={'inline-flex'}>
        <Box key={popCount}
             as={'span'}
             display={'inline-flex'}
             animation={isCelebrating ? `${markPop} 420ms cubic-bezier(0.34, 1.56, 0.64, 1)` : undefined}
             sx={{ [REDUCED_MOTION]: { animation: 'none' } }}
             >
          {isMarked ? <StarFill /> : <Star />}
        </Box>
        {isCelebrating && <MarkBurst key={popCount} onEnd={() => setIsPopping(false)} />}
      </Box>
    </IconButton>
  );
});
