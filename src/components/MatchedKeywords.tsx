import { HStack, Tag, type StackProps } from '@chakra-ui/react';
import { HighlightedText } from './HighlightedText';
import type { SearchTerm } from '../utils/searchText';

// 検索に当たったキーワード。名前や題名に当たっていないときに、なぜ出たのかが分かるよう添える。
export function MatchedKeywords({ keywords, terms, ...rest }: { keywords: string[]; terms?: SearchTerm[] } & StackProps) {
  if (keywords.length === 0) {
    return null;
  }
  return (
    <HStack spacing={'1'} flexWrap={'wrap'} {...rest}>
      {keywords.map((keyword) => (
        <Tag key={keyword} size={'sm'} variant={'outline'} borderRadius={'full'} fontWeight={'normal'} color={'fg.secondary'} boxShadow={'inset 0 0 0 1px var(--chakra-colors-border-default)'}>
          <HighlightedText text={keyword} terms={terms} />
        </Tag>
      ))}
    </HStack>
  );
}
