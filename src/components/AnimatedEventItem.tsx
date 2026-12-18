import { chakra } from '@chakra-ui/react';
import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

const MotionEventItem = motion(chakra.div);

// 絞り込みでイベントが出入りするときに、ふわっと表示・非表示し、残りの位置を滑らかに詰める
export function AnimatedEventItem({ children }: { children: ReactNode }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <MotionEventItem layout={!shouldReduceMotion}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
                      >
      {children}
    </MotionEventItem>
  );
}
