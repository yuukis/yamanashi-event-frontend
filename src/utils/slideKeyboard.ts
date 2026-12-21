import { useEffect, useRef } from 'react';

export type SlideKeyboardActions = {
  next: () => void;
  prev: () => void;
  togglePause: () => void;
  toggleFullscreen: () => void;
  toggleTheme: () => void;
};

// ボタンなどにフォーカスがあるときの Space / Enter は、その要素自身の操作に任せる
// (ここでも処理すると、一時停止ボタンを押したのに二重に切り替わる)。
// Space を自分で扱う要素(ボタンを押す、入力欄に空白を打つ)。リンクは Space では何もしないので含めない
// (QR コードの枠を押した後にリンクにフォーカスが残っていても、Space で再開できるように)。
function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, input, select, textarea, [contenteditable="true"]') !== null;
}

// 文字のキーは、日本語入力が全角のままだと key が「ｆ」や「Process」(変換中)、かな入力では「は」になって届く。
// 半角の英数字が届いたときはその文字で判定し(Dvorak などで、F 以外の位置のキーに反応しないように)、
// それ以外が届いたときだけ、キーボード上の位置(code)で判定する。
type KeyLike = Pick<KeyboardEvent, 'key' | 'code'>;

const SINGLE_ASCII = /^[\x21-\x7e]$/;

function isLetterKey(event: KeyLike, letter: 'F' | 'T'): boolean {
  if (SINGLE_ASCII.test(event.key)) {
    return event.key.toUpperCase() === letter;
  }
  // 全角の文字は、code が来ない環境(一部のリモコンなど)でも分かるよう、文字でも判定する
  const fullWidth = String.fromCharCode(letter.charCodeAt(0) + 0xfee0);
  return event.code === `Key${letter}` || [fullWidth, fullWidth.toLowerCase()].includes(event.key);
}

function isSpaceKey(event: KeyLike): boolean {
  return event.code === 'Space' || event.key === ' ' || event.key === '\u3000';
}

// ← → (PageUp / PageDown も。プレゼン用リモコンが送るキー)で前後、Space で一時停止と再開、
// F で全画面、T でライト表示とダーク表示の切り替え。
export function getSlideKeyAction(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat' | 'target'>): keyof SlideKeyboardActions | null {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  if (isSpaceKey(event)) {
    return event.repeat || isInteractiveTarget(event.target) ? null : 'togglePause';
  }
  if (isLetterKey(event, 'F')) {
    return event.repeat ? null : 'toggleFullscreen';
  }
  if (isLetterKey(event, 'T')) {
    return event.repeat ? null : 'toggleTheme';
  }
  switch (event.key) {
    case 'ArrowRight':
    case 'PageDown':
      return 'next';
    case 'ArrowLeft':
    case 'PageUp':
      return 'prev';
    default:
      return null;
  }
}

export function useSlideKeyboard(actions: SlideKeyboardActions) {
  const actionsRef = useRef(actions);

  useEffect(() => {
    actionsRef.current = actions;
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const action = getSlideKeyAction(event);
      if (!action) {
        return;
      }
      // Space でページがスクロールしたり、矢印キーで別の要素が動いたりしないようにする。
      event.preventDefault();
      actionsRef.current[action]();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
