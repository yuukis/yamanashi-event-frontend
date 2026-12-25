import { Children, forwardRef, type ReactNode } from 'react';
import { Box, HStack, Heading, Stack, StackDivider, Text, type BoxProps, type HeadingProps, type StackProps } from '@chakra-ui/react';
import { STICKY_HEADING_TOP, STICKY_HEADING_STUCK_SHADOW } from './Site';
import { ActiveFilterBadge } from './ActiveFilterBadge';
import { ANCHOR_SCROLL_MARGIN_TOP } from '../utils/layout';
import { VOICE_HEADING_PROPS, VOICE_TEXT_PROPS } from '../voiceText';

type SectionToolbarProps = StackProps & {
  isStuck: boolean;
};

// 一覧セクションの見出しバー。スクロールすると上端に貼り付き、貼り付いて
// いる間だけ影を付ける(isStuck は useIsHeadingStuck から渡す)。
export const SectionToolbar = forwardRef<HTMLDivElement, SectionToolbarProps>(function SectionToolbar(
  { isStuck, children, ...rest },
  ref,
) {
  return (
    <Stack ref={ref}
           direction={'row'}
           spacing={'2'}
           position={'sticky'}
           top={STICKY_HEADING_TOP}
           zIndex={'docked'}
           bg={'bg.page'}
           // PC ではカードと同じ幅になり、カードの外側に出る影が両脇に見えてしまうため、
           // 左右に少し広げて隠す(広げた分は余白で戻し、見出しの位置は変えない)。
           mx={{ base: '0', md: '-1' }}
           px={{ base: '4', md: '1' }}
           py={'3'}
           align={'center'}
           minH={'3.5rem'}
           scrollMarginTop={ANCHOR_SCROLL_MARGIN_TOP}
           boxShadow={isStuck ? STICKY_HEADING_STUCK_SHADOW : 'none'}
           transition={'box-shadow 150ms ease-out'}
           {...rest}
           >
      {children}
    </Stack>
  );
});

type SectionHeadingProps = HeadingProps & {
  count?: number | null;
  countUnit?: string;
};

// 件数は見出しの外に並べる。見出しのアクセシブルネームを
// 「今後の開催予定」のような短い名前のまま保つため。
export function SectionHeading({ count, countUnit = '件', children, ...rest }: SectionHeadingProps) {
  return (
    <HStack spacing={'2'} align={'baseline'} flexShrink={0}>
      <Heading as={'h2'} size={{ base: 'md', md: 'lg' }} {...VOICE_HEADING_PROPS} color={'fg.default'} {...rest}>
        {children}
      </Heading>
      {count !== undefined && count !== null && (
        <Text fontSize={'sm'} color={'fg.muted'} whiteSpace={'nowrap'}>
          {count}{countUnit}
        </Text>
      )}
    </HStack>
  );
}

// 白地・角丸・薄い枠のパネル。サイドバーやプロフィール欄に使う。
export function SurfaceCard({ children, ...rest }: BoxProps) {
  return (
    <Box bg={'bg.surface'}
         border={'1px solid'}
         borderColor={'border.default'}
         borderRadius={'xl'}
         p={{ base: '4', md: '5' }}
         {...rest}
         >
      {children}
    </Box>
  );
}

// 押せるカードを入れたまとまり(コミュニティの棚・アーカイブの年)を縦に並べる。
// 枠は押せるものにだけ付ける決まりなので、まとまりはカードで囲まず、上下と間の線で区切る。
export function DividedStack({ children, ...rest }: StackProps) {
  // 絞り込みで中身がなくなったとき、上下の線だけが残らないようにする
  if (Children.toArray(children).length === 0) {
    return null;
  }
  return (
    <Stack spacing={{ base: '5', md: '6' }}
           py={{ base: '5', md: '6' }}
           borderY={'1px solid'}
           borderColor={'border.strong'}
           divider={<StackDivider borderColor={'border.strong'} />}
           {...rest}
           >
      {children}
    </Stack>
  );
}

// 隣に並ぶイベント一覧(EventListView)と同じく、スマホでは左右に余白を取る。
// 既に左右の余白がある入れ物の中では mx={'0'} を渡す。
// ふだん白いカードが並ぶ場所が空いていることを表すので、白い地は敷かず点線の枠だけにする
// (白い地があると押せるカードに見える。枠線と白い地は押せるものだけの約束)。
export function EmptyStateBox({ children, ...rest }: BoxProps) {
  return (
    <Box border={'1px dashed'}
         borderColor={'border.strong'}
         borderRadius={'xl'}
         mx={{ base: '4', md: '0' }}
         p={'6'}
         textAlign={'center'}
         {...VOICE_TEXT_PROPS}
         fontWeight={'medium'}
         {...rest}
         >
      {children}
    </Box>
  );
}

type ActiveFilterRowProps = {
  selectedKeyword: string | null;
  selectedGroupName: string | null;
  selectedAreaName: string | null;
  onClearKeyword: () => void;
  onClearGroup: () => void;
  onClearArea: () => void;
};

export function ActiveFilterRow(props: ActiveFilterRowProps) {
  return (
    <HStack px={{ base: '4', md: '0' }} pb={'3'} spacing={'2'}>
      <Text fontSize={'sm'} color={'fg.muted'}>絞り込み中:</Text>
      <ActiveFilterBadge {...props} />
    </HStack>
  );
}

export function PageIntro({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <Stack direction={{ base: 'column', md: 'row' }}
           align={{ base: 'stretch', md: 'flex-end' }}
           spacing={'3'}
           >
      <Box flex={'1'} minW={0}>
        <Heading as={'h1'} size={{ base: 'xl', md: '2xl' }} {...VOICE_HEADING_PROPS} color={'fg.default'} lineHeight={'short'}>
          {title}
        </Heading>
        {description && (
          <Text fontSize={'sm'} {...VOICE_TEXT_PROPS} fontWeight={'medium'} color={'fg.muted'} mt={{ base: '2', md: '3' }}>{description}</Text>
        )}
      </Box>
      {actions}
    </Stack>
  );
}
