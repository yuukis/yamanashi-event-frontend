import { isValidAvatarDataUrl } from './avatarImage';
import {
  INTRO_CARD_MAX_EVENTS,
  INTRO_CARD_MAX_GROUPS,
  INTRO_CARD_MAX_NAME_LENGTH,
  hasUnsafeText,
  isValidProfileUrl,
  normalizeIntroCardName,
  stripUnsafeText,
  type IntroCard,
} from './introCard';
import {
  MAX_RECEIVED_CARDS,
  importReceivedCards,
  loadReceivedCards,
  normalizeCardCode,
  normalizeCardDay,
  receivedCardKey,
  type ReceivedCard,
} from './introCardReceived';
import { loadIntroCard, saveIntroCard } from './introCardStore';
import { getReceivedAvatars } from './receivedAvatarStore';
import { getMarkedEventsSnapshot } from './markedEventsStore';
import { notifyIntroCardsChanged } from './introCardEvents';

// 引き継ぎ(sync-backend の POST /sync の version 2)で、星と一緒に送るイベント名刺。
// 自分の名刺と、もらった名刺(Issue: yuukis/yamanashi-event-sync-backend#13)

// もらった名刺の画像は、新しい名刺から順にこの合計の文字数まで送る。超えた古い名刺は画像なしで送る
export const SYNC_AVATAR_BUDGET = 1024 * 1024;
export const MAX_SYNC_SEEN_MARKED_UIDS = 2000;
const MAX_ID_LENGTH = 200;
const MAX_PLACE_TITLE_LENGTH = 200;
const MAX_RECEIVED_AT_LENGTH = 40;

type SyncCardWire = {
  name?: string;
  profile_url?: string;
  avatar?: string;
  groups: string[];
  events: string[];
  seen_marked_uids: string[];
};

type SyncReceivedCardWire = {
  code: string;
  issued_on: string;
  received_at: string;
  name?: string;
  profile_url?: string;
  avatar?: string;
  groups: string[];
  events: string[];
  place?: string;
  place_title?: string;
};

export type SyncCardsPayload = { card?: SyncCardWire; received_cards?: SyncReceivedCardWire[] };

export type SyncCards = {
  card: IntroCard | null;
  received: { card: ReceivedCard; avatar: string | null }[];
};

export const EMPTY_SYNC_CARDS: SyncCards = { card: null, received: [] };

export function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH && !hasUnsafeText(value);
}

function isIdList(value: unknown, max: number): value is string[] {
  return Array.isArray(value) && value.length <= max && value.every(isId);
}

function isSafeName(value: unknown): value is string {
  return typeof value === 'string' && Array.from(value).length <= INTRO_CARD_MAX_NAME_LENGTH && !hasUnsafeText(value);
}

// 送るものがあるか(星が無くても、名刺があれば送れる)
export function countSyncCards(): { hasCard: boolean; receivedCount: number } {
  return { hasCard: loadIntroCard() !== null, receivedCount: loadReceivedCards().length };
}

function toCardWire(card: IntroCard): SyncCardWire {
  const name = normalizeIntroCardName(card.name);
  return {
    ...(name ? { name } : {}),
    ...(isValidProfileUrl(card.profileUrl) ? { profile_url: card.profileUrl } : {}),
    ...(isValidAvatarDataUrl(card.avatar) ? { avatar: card.avatar } : {}),
    groups: card.groups.filter(isId).slice(0, INTRO_CARD_MAX_GROUPS),
    events: card.events.filter(isId).slice(0, INTRO_CARD_MAX_EVENTS),
    seen_marked_uids: card.seenMarkedUids.filter(isId).slice(-MAX_SYNC_SEEN_MARKED_UIDS),
  };
}

function toReceivedWire(card: ReceivedCard, avatar: string | null): SyncReceivedCardWire {
  const placeTitle = card.placeTitle ? Array.from(stripUnsafeText(card.placeTitle)).slice(0, MAX_PLACE_TITLE_LENGTH).join('') : '';
  return {
    code: card.code,
    issued_on: card.issuedOn,
    received_at: card.receivedAt,
    ...(isSafeName(card.name) && card.name ? { name: card.name } : {}),
    ...(card.profileUrl && isValidProfileUrl(card.profileUrl) ? { profile_url: card.profileUrl } : {}),
    ...(avatar ? { avatar } : {}),
    groups: card.groups.filter(isId).slice(0, INTRO_CARD_MAX_GROUPS),
    events: card.events.filter(isId).slice(0, INTRO_CARD_MAX_EVENTS),
    ...(isId(card.place) ? { place: card.place } : {}),
    ...(placeTitle ? { place_title: placeTitle } : {}),
  };
}

// 送るものの選び方。引き継ぎのページで、送る人がチェックボックスで選ぶ
export type SyncCardsSelection = { card: boolean; received: boolean };

// この端末の名刺のうち選んだものを、送る形にする。もらった名刺の画像は IndexedDB から読む
export async function buildSyncCardsPayload(selection: SyncCardsSelection = { card: true, received: true }): Promise<SyncCardsPayload> {
  const card = selection.card ? loadIntroCard() : null;
  const received = selection.received ? loadReceivedCards() : [];
  const avatars = received.length > 0 ? await getReceivedAvatars(received.map(receivedCardKey), { waitForAll: true }) : new Map<string, string>();
  let budget = SYNC_AVATAR_BUDGET;
  const receivedWire = received.map((item) => {
    const avatar = avatars.get(receivedCardKey(item)) ?? null;
    if (avatar && avatar.length <= budget) {
      budget -= avatar.length;
      return toReceivedWire(item, avatar);
    }
    return toReceivedWire(item, null);
  });
  return {
    ...(card ? { card: toCardWire(card) } : {}),
    ...(receivedWire.length > 0 ? { received_cards: receivedWire } : {}),
  };
}

function parseCard(value: unknown): IntroCard | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  if (!isIdList(data.groups, INTRO_CARD_MAX_GROUPS) || !isIdList(data.events, INTRO_CARD_MAX_EVENTS)
    || !isIdList(data.seen_marked_uids, MAX_SYNC_SEEN_MARKED_UIDS)) {
    return null;
  }
  return {
    name: isSafeName(data.name) ? data.name : '',
    profileUrl: typeof data.profile_url === 'string' && isValidProfileUrl(data.profile_url) ? data.profile_url : '',
    avatar: isValidAvatarDataUrl(data.avatar) ? data.avatar : '',
    groups: data.groups,
    events: data.events,
    seenMarkedUids: data.seen_marked_uids,
  };
}

function parseReceived(value: unknown): { card: ReceivedCard; avatar: string | null } | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  const code = typeof data.code === 'string' ? normalizeCardCode(data.code) : null;
  const issuedOn = typeof data.issued_on === 'string' ? normalizeCardDay(data.issued_on) : null;
  const receivedAt = typeof data.received_at === 'string' && data.received_at.length <= MAX_RECEIVED_AT_LENGTH
    && !Number.isNaN(new Date(data.received_at).getTime()) ? data.received_at : null;
  if (!code || code !== data.code || !issuedOn || !receivedAt
    || !isIdList(data.groups, INTRO_CARD_MAX_GROUPS) || !isIdList(data.events, INTRO_CARD_MAX_EVENTS)) {
    return null;
  }
  const placeTitle = typeof data.place_title === 'string' && data.place_title.length > 0
    && Array.from(data.place_title).length <= MAX_PLACE_TITLE_LENGTH && !hasUnsafeText(data.place_title) ? data.place_title : undefined;
  return {
    card: {
      code,
      issuedOn,
      receivedAt,
      name: isSafeName(data.name) && data.name ? data.name : null,
      profileUrl: typeof data.profile_url === 'string' && isValidProfileUrl(data.profile_url) ? data.profile_url : null,
      groups: data.groups,
      events: data.events,
      place: isId(data.place) ? data.place : null,
      ...(placeTitle ? { placeTitle } : {}),
    },
    avatar: isValidAvatarDataUrl(data.avatar) ? data.avatar : null,
  };
}

// 受け取った中身から名刺を読む。読めない項目・名刺は落とし、読めたものだけを取り込む
export function parseSyncCards(data: Record<string, unknown>): SyncCards {
  const card = data.card === undefined ? null : parseCard(data.card);
  const received = Array.isArray(data.received_cards)
    ? data.received_cards.slice(0, MAX_RECEIVED_CARDS).map(parseReceived).filter((item): item is NonNullable<typeof item> => item !== null)
    : [];
  return { card, received };
}

// 自分の名刺は、送られてきたらこの端末の名刺を上書きする(持ってきたくないときは、送る側で外してもらう)。
// もらった名刺は足し合わせる(上書きすると、この端末にしかない名刺が消えるため)
// 星を取り込んだあとに呼ぶこと。受け取る端末の★を「一度入れた星の会」に足し、
// 名刺の画面を開いたときに、送られてきた名刺に無い会が「新しい★」として足されないようにする
export function mergeSyncCards(cards: SyncCards): { isCardAdded: boolean; receivedAdded: number } {
  let isCardAdded = false;
  if (cards.card) {
    const seenMarkedUids = [...new Set([...cards.card.seenMarkedUids, ...Object.keys(getMarkedEventsSnapshot().records)])];
    isCardAdded = saveIntroCard({ ...cards.card, seenMarkedUids });
  }
  const receivedAdded = cards.received.length > 0 ? importReceivedCards(cards.received, notifyIntroCardsChanged) : 0;
  if (isCardAdded || receivedAdded > 0) {
    notifyIntroCardsChanged();
  }
  return { isCardAdded, receivedAdded };
}
