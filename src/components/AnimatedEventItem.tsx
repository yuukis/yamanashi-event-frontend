import { chakra } from '@chakra-ui/react';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

const MotionEventItem = motion(chakra.div);

// Stack の spacing prop と同じ値にすること
export const EVENT_LIST_SPACING = { base: '0', md: '0.5em' };
export const EVENT_LIST_SPACING_COMPACT = { base: '0', md: '0.15em' };

type AnimatedEventItemVariant = 'list' | 'compact' | 'grid' | 'card';

export function AnimatedEventItem({
  children,
  variant = 'list',
}: {
  children: ReactNode;
  variant?: AnimatedEventItemVariant;
}) {
  const shouldReduceMotion = useReducedMotion();

  const prevVariantRef = useRef(variant);
  const variantJustChanged = prevVariantRef.current !== variant;
  useEffect(() => {
    prevVariantRef.current = variant;
  }, [variant]);

  const listSx = variant === 'grid'
    ? { h: '100%' }
    : variant === 'card'
    ? {}
    : {
        '&:not(:last-child)': {
          paddingBottom: variant === 'compact' ? EVENT_LIST_SPACING_COMPACT : EVENT_LIST_SPACING,
          borderBottomWidth: '1px',
          borderColor: 'gray.200',
        },
      };

  return (
    <MotionEventItem layout={!shouldReduceMotion && !variantJustChanged}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
                      sx={listSx}
                      >
      {children}
    </MotionEventItem>
  );
}
