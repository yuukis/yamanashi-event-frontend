// 文字の折り返しが変わりうるときに onChange を呼ぶ。ウィンドウの幅が変わったときに加えて、
// Web フォントの読み込みが終わったときも呼ぶ(代わりのフォントで測った行数が、読み込み後に変わるため)。
// 返り値は購読をやめる関数。
export function subscribeTextLayoutChange(onChange: () => void): () => void {
  let isActive = true;
  const handle = () => {
    if (isActive) {
      onChange();
    }
  };
  window.addEventListener('resize', handle);
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  fonts?.addEventListener?.('loadingdone', handle);
  fonts?.ready?.then(handle).catch(() => {});
  return () => {
    isActive = false;
    window.removeEventListener('resize', handle);
    fonts?.removeEventListener?.('loadingdone', handle);
  };
}
