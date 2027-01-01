// 星を付けた瞬間の手応え。星のボタン(カード・詳細パネル・受け取った名刺)と、
// スマホのクイックメニューから星を付けたときに呼ぶ。外したときは呼ばない(取り消しは静かに)。

// window へ送るイベント。一覧の見出しの星ピルが受け取って弾む。
export const EVENT_MARKED_EVENT = 'yamanashi:event-marked';

// 星ピルは星付きが1件もないと出ていないので、最初の1つを付けた直後に現れる。
// 現れたピルが「今付けたから現れた」のか「ページを開いたときからある」のかを見分けるため、時刻を残す。
const JUST_MARKED_MS = 1000;
let lastMarkedAt = Number.NEGATIVE_INFINITY;

// 振動は短く1回だけ。対応していない端末(iPhone・PC)では何も起きない。
const MARK_VIBRATION_MS = 12;

export function notifyEventMarked() {
  lastMarkedAt = Date.now();
  window.dispatchEvent(new Event(EVENT_MARKED_EVENT));
  navigator.vibrate?.(MARK_VIBRATION_MS);
}

export function wasEventMarkedJustNow(): boolean {
  return Date.now() - lastMarkedAt < JUST_MARKED_MS;
}
