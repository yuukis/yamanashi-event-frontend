import { Fragment } from 'react';
import { splitHeadingPhrases } from '../../utils/slides';

// 見出しの文字を、改行してよい位置(空白と句読点の後ろ)で区切って並べる。
// かたまりの中では改行せず、1 行に入りきらないかたまりだけ中で折り返す(slides.css の .slides-phrase)。
export function PhraseHeading({ text }: { text: string }) {
  return (
    <>
      {splitHeadingPhrases(text).map((token, index) => (
        token === ' '
          ? <Fragment key={index}>{' '}</Fragment>
          // 句読点の後ろで区切ったかたまりどうしは空白がないので、<wbr> で改行してよいことを示す。
          : <Fragment key={index}><span className={'slides-phrase'}>{token}</span><wbr /></Fragment>
      ))}
    </>
  );
}
