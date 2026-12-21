// タブレットなどで画面をタップしてスライドをめくる。左の 3 分の 1 で前へ、残りで次へ
// (電子書籍などと同じく、次へ進むほうを広くする)。
// マウスのクリックではめくらない。投影用の PC で、ウィンドウを選ぶためのクリックや、
// 操作バーを出そうとしたクリックでスライドが進んでしまわないように。
// リンク(QR コードの枠)やボタンのタップは、それぞれの操作を優先する。

export type SlideTapAction = 'prev' | 'next';

export const PREV_TAP_AREA_RATIO = 1 / 3;

export function isTapPointer(pointerType: string | null | undefined): boolean {
  return pointerType === 'touch' || pointerType === 'pen';
}

export function getSlideTapAction({
  clientX,
  left,
  width,
  pointerType,
  target,
}: {
  clientX: number;
  left: number;
  width: number;
  pointerType: string | null | undefined;
  target: EventTarget | null;
}): SlideTapAction | null {
  if (!isTapPointer(pointerType) || width <= 0) {
    return null;
  }
  if (target instanceof Element && target.closest('a[href], button') !== null) {
    return null;
  }
  return clientX - left < width * PREV_TAP_AREA_RATIO ? 'prev' : 'next';
}
