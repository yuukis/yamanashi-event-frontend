import { useEffect, useRef } from 'react';

export type SlideKeyboardActions = {
  next: () => void;
  prev: () => void;
  togglePause: () => void;
  toggleFullscreen: () => void;
};

// ボタンなどにフォーカスがあるときの Space / Enter は、その要素自身の操作に任せる
// (ここでも処理すると、一時停止ボタンを押したのに二重に切り替わる)。
// Space を自分で扱う要素(ボタンを押す、入力欄に空白を打つ)。リンクは Space では何もしないので含めない
// (QR コードの枠を押した後にリンクにフォーカスが残っていても、Space で再開できるように)。
function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, input, select, textarea, [contenteditable="true"]') !== null;
}

// ← → (PageUp / PageDown も。プレゼン用リモコンが送るキー)で前後、Space で一時停止と再開、F で全画面。
export function getSlideKeyAction(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat' | 'target'>): keyof SlideKeyboardActions | null {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  switch (event.key) {
    case 'ArrowRight':
    case 'PageDown':
      return 'next';
    case 'ArrowLeft':
    case 'PageUp':
      return 'prev';
    case ' ':
      return event.repeat || isInteractiveTarget(event.target) ? null : 'togglePause';
    case 'f':
    case 'F':
      return event.repeat ? null : 'toggleFullscreen';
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
