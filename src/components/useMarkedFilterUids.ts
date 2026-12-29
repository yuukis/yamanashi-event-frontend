import { useState, useSyncExternalStore } from 'react';
import { getMarkedEventsSnapshot, subscribeMarkedEvents } from '../utils/markedEventsStore';

const EMPTY_UIDS: ReadonlySet<string> = new Set();

// 星の絞り込み中に表示するイベントの uid。絞り込んでいる間に一度でも星が付いて
// いたものは、星を外しても絞り込みを解除するまで残す。外したとたんにカード(と、
// カードが持つ詳細パネル)が消えると、付け直せず、開いていたパネルも閉じてしまうため。
// 絞り込んでいないときは null を返す。
export function useMarkedFilterUids(isActive: boolean): ReadonlySet<string> | null {
  const markedEventsData = useSyncExternalStore(subscribeMarkedEvents, getMarkedEventsSnapshot);
  const [retained, setRetained] = useState<ReadonlySet<string>>(EMPTY_UIDS);

  if (!isActive) {
    if (retained.size > 0) {
      setRetained(EMPTY_UIDS);
    }
    return null;
  }
  const added = Object.keys(markedEventsData.records).filter((uid) => !retained.has(uid));
  if (added.length === 0) {
    return retained;
  }
  const next = new Set([...retained, ...added]);
  setRetained(next);
  return next;
}
