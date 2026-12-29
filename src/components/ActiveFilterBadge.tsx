import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, HStack, IconButton, Text, VisuallyHidden, Wrap, WrapItem } from '@chakra-ui/react';
import { StarFill } from '@chakra-icons/bootstrap';
import { SmallCloseIcon } from '@chakra-ui/icons';
import '../style.css';

const PULSE_ANIMATION_MS = 220;

type ActiveFilterBadgeProps = {
  selectedKeyword: string | null;
  selectedGroupName: string | null;
  selectedAreaName: string | null;
  // 星を付けたイベントだけの表示。ほかの条件と重ねられるので、別のバッジにする
  isMarkedOnly?: boolean;
  onClearKeyword: () => void;
  onClearGroup: () => void;
  onClearArea: () => void;
  onClearMarked?: () => void;
};

type BadgeColors = { bg: string; border: string; text: string; hoverBg: string };

const MARKED_COLORS: BadgeColors = { bg: 'bg.yellowSubtle', border: 'yellow.400', text: 'fg.yellow', hoverBg: 'bg.yellowMuted' };

// 見た目はカードと同じ星のアイコンで「★付き」と見せる。文字の「★」は読み上げで
// 「黒星」と読まれることがあるため使わず、読み上げには「星」と伝える
const MARKED_BADGE_TEXT = (
  <>
    <Box as={StarFill} display={'inline-block'} verticalAlign={'-0.125em'} aria-hidden />
    <VisuallyHidden>星</VisuallyHidden>
    付き
  </>
);

export function ActiveFilterBadge({
  selectedKeyword,
  selectedGroupName,
  selectedAreaName,
  isMarkedOnly = false,
  onClearKeyword,
  onClearGroup,
  onClearArea,
  onClearMarked,
}: ActiveFilterBadgeProps) {
  const highlightedText = selectedGroupName ?? selectedAreaName ?? selectedKeyword;
  const showsMarked = isMarkedOnly && onClearMarked !== undefined;

  if (!highlightedText && !showsMarked) {
    return null;
  }

  const onClear = selectedGroupName ? onClearGroup : selectedAreaName ? onClearArea : onClearKeyword;
  const colors: BadgeColors = selectedGroupName
    ? { bg: 'bg.impactSubtle', border: 'impact.500', text: 'fg.impact', hoverBg: 'bg.impactMuted' }
    : selectedAreaName
    ? { bg: 'bg.secondarySubtle', border: 'secondary.700', text: 'fg.green', hoverBg: 'bg.secondaryMuted' }
    : { bg: 'bg.primarySubtle', border: 'primary.500', text: 'fg.primarySoft', hoverBg: 'bg.primaryMuted' };

  return (
    <Wrap spacing={'1.5'} minW={0}>
      {highlightedText && (
        <WrapItem minW={0} maxW={'100%'}>
          {/* 条件が変わったら作り直し、前の条件に予約した解除を取り消す */}
          <FilterBadge key={`${selectedGroupName ? 'group' : selectedAreaName ? 'area' : 'keyword'}:${highlightedText}`}
                       highlightedText={highlightedText}
                       suffix={' で絞り込み中'}
                       clearLabel={'絞り込みを解除'}
                       colors={colors}
                       onClear={onClear}
                       />
        </WrapItem>
      )}
      {showsMarked && (
        <WrapItem minW={0} maxW={'100%'}>
          <FilterBadge highlightedText={MARKED_BADGE_TEXT}
                       suffix={'だけ表示中'}
                       clearLabel={'星付きの絞り込みを解除'}
                       colors={MARKED_COLORS}
                       onClear={onClearMarked}
                       />
        </WrapItem>
      )}
    </Wrap>
  );
}

function FilterBadge({
  highlightedText,
  suffix,
  clearLabel,
  colors,
  onClear,
}: {
  highlightedText: ReactNode;
  suffix: string;
  clearLabel: string;
  colors: BadgeColors;
  onClear: () => void;
}) {
  const [isPressed, setIsPressed] = useState(false);
  const clearTimerRef = useRef<number | null>(null);

  // 解除はアニメーションの後に動く。その前にバッジが消えたら(スイッチやメニューで先に
  // 条件を変えたら)、予約した解除は取り消し、後から別の操作を打ち消さないようにする
  useEffect(() => () => {
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
    }
  }, []);

  const handlePress = () => {
    if (isPressed) {
      return;
    }
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      onClear();
      return;
    }
    setIsPressed(true);
    clearTimerRef.current = window.setTimeout(() => {
      clearTimerRef.current = null;
      onClear();
    }, PULSE_ANIMATION_MS);
  };

  return (
    <HStack flexShrink={1}
            minW={0}
            px={'3'} py={'1'}
            spacing={'1'}
            bg={colors.bg}
            border={'1px solid'}
            borderColor={colors.border}
            borderRadius={'full'}
            cursor={'pointer'}
            transition={'box-shadow 100ms ease-out'}
            _hover={{boxShadow: 'sm'}}
            className={isPressed ? 'active-filter-badge-pulse' : undefined}
            onAnimationEnd={() => setIsPressed(false)}
            onClick={handlePress}
            >
      <Text fontSize={'xs'}
            color={colors.text}
            noOfLines={1}
            minW={0}
            >
        <Text as={'span'} fontWeight={'bold'}>{highlightedText}</Text>
        <Text as={'span'} fontWeight={'normal'}>{suffix}</Text>
      </Text>
      <IconButton aria-label={clearLabel}
                  icon={<SmallCloseIcon />}
                  size={'xs'}
                  variant={'ghost'}
                  color={colors.text}
                  minW={'auto'}
                  h={'auto'}
                  p={'0.5'}
                  flexShrink={0}
                  _hover={{bg: colors.hoverBg}}
                  />
    </HStack>
  );
}
