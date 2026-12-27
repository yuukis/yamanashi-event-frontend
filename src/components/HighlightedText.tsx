import { chakra } from '@chakra-ui/react';
import { splitByMatches, type SearchMode, type SearchTerm } from '../utils/searchText';

// 検索に当たった部分に淡い色を付ける。terms がなければ文字をそのまま出す。
export function HighlightedText({ text, terms = [], mode }: { text: string; terms?: SearchTerm[]; mode?: SearchMode }) {
  if (terms.length === 0) {
    return <>{text}</>;
  }
  return (
    <>
      {splitByMatches(text, terms, mode).map((part, index) => (
        part.isMatch
          ? <chakra.mark key={index} bg={'bg.highlight'} color={'inherit'} borderRadius={'sm'}>{part.text}</chakra.mark>
          : part.text
      ))}
    </>
  );
}
