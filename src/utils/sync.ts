import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useToast } from '@chakra-ui/react';
import { isLocalStorageAvailable, getMarkedEventsSnapshot, updateMarkedEventsData } from './markedEventsStore';
import { mergeMarkedEvents } from './markedEvents';
import { SYNC_API_ORIGIN as SYNC_ORIGIN } from './syncOrigin';
import { EMPTY_SYNC_CARDS, isId, mergeSyncCards, parseSyncCards, type SyncCards, type SyncCardsPayload } from './syncCards';

export const SYNC_QUERY_PARAM = 'sync';

// mergeMarkedEventsがuidをオブジェクトキーとして書き込むため、プロトタイプ
// 汚染につながりうる名前をここで拒否する。
const UNSAFE_UID_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// sync-backend の version 2 が受け付ける件数
export const MAX_SYNC_UIDS = 5000;

export type SyncIssueResult = {
  code: string;
  expiresAt: string;
};

// 引き継ぐ中身: 星(uids)と、イベント名刺(自分の名刺・もらった名刺)
export type SyncData = { uids: string[]; cards: SyncCards };

// version 2 で、星と名刺をまとめて送る(sync-backend#13)。
// 形の正しくない uid が1件でもあると全体を断られるので、除いて送る。上限を超えたら新しい星を残す
export async function createSyncCode(uids: string[], cards: SyncCardsPayload = {}): Promise<SyncIssueResult> {
  const sendableUids = uids.filter((uid) => isId(uid) && !UNSAFE_UID_KEYS.has(uid)).slice(-MAX_SYNC_UIDS);
  let data: unknown;
  try {
    const res = await axios.post(`${SYNC_ORIGIN}/sync`, { version: 2, uids: sendableUids, ...cards });
    data = res.data;
  } catch {
    throw new Error('コードの発行に失敗しました。しばらくしてから再度お試しください。');
  }

  const candidate = data as { code?: unknown; expires_at?: unknown };
  if (typeof candidate.code !== 'string' || typeof candidate.expires_at !== 'string') {
    throw new Error('コードの発行に失敗しました。しばらくしてから再度お試しください。');
  }
  return { code: candidate.code, expiresAt: candidate.expires_at };
}

// version 1(星だけ)も version 2(星と名刺)も読む
export async function fetchSyncData(code: string): Promise<SyncData> {
  let data: unknown;
  try {
    const res = await axios.get(`${SYNC_ORIGIN}/sync/${encodeURIComponent(code)}`);
    data = res.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      throw new Error('コードが見つからないか、有効期限が切れています。もう一度発行し直してください。');
    }
    throw new Error('データの取得に失敗しました。しばらくしてから再度お試しください。');
  }

  const candidate = data as { version?: unknown; uids?: unknown };
  if (
    (candidate.version !== 1 && candidate.version !== 2)
    || !Array.isArray(candidate.uids)
    || !candidate.uids.every((uid) => typeof uid === 'string' && !UNSAFE_UID_KEYS.has(uid))
  ) {
    throw new Error('同期データの形式が不正です。');
  }
  const cards = candidate.version === 2 ? parseSyncCards(data as Record<string, unknown>) : EMPTY_SYNC_CARDS;
  // 形の正しくない uid は、星として残さないよう取り込まない
  return { uids: candidate.uids.filter(isId), cards };
}

// 取り込んだものを「星 3件・自分の名刺・もらった名刺 5枚を取り込みました」のように知らせる
export function mergeSyncDataAndNotify({ uids, cards }: SyncData, toast: ReturnType<typeof useToast>): void {
  const before = new Set(Object.keys(getMarkedEventsSnapshot().records));
  const addedUids = [...new Set(uids)].filter((uid) => !before.has(uid)).length;
  if (uids.length > 0) {
    updateMarkedEventsData((previous) => mergeMarkedEvents(previous, uids, new Date()));
  }
  const { isCardAdded, receivedAdded } = mergeSyncCards(cards);
  const parts = [
    addedUids > 0 ? `星 ${addedUids}件` : null,
    isCardAdded ? '自分の名刺' : null,
    receivedAdded > 0 ? `もらった名刺 ${receivedAdded}枚` : null,
  ].filter((part): part is string => part !== null);
  toast({
    position: 'bottom',
    duration: 4000,
    isClosable: true,
    status: 'success',
    title: parts.length > 0 ? `${parts.join('・')}を取り込みました` : 'この端末にはすでにすべての記録があります',
  });
}

// SiteHeaderContentは固定/非固定の2枚が同時にマウントされるため、二重
// 取り込みを避けるためSiteHeader本体(1回だけ呼ばれる場所)から呼び出すこと。
export function useSyncCodeFromUrl(): void {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const hasProcessedRef = useRef(false);

  useEffect(() => {
    const code = searchParams.get(SYNC_QUERY_PARAM);
    if (!SYNC_ORIGIN || !code || hasProcessedRef.current || !isLocalStorageAvailable()) {
      return;
    }
    hasProcessedRef.current = true;

    fetchSyncData(code)
      .then((syncData) => mergeSyncDataAndNotify(syncData, toast))
      .catch((err: Error) => {
        toast({
          position: 'bottom',
          duration: 5000,
          isClosable: true,
          status: 'error',
          title: err.message,
        });
      })
      .finally(() => {
        searchParams.delete(SYNC_QUERY_PARAM);
        setSearchParams(searchParams, { replace: true });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
