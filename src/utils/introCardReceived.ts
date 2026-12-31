import axios from 'axios';
import { isFutureEvent } from './eventGroups';
import { sortByStartedAtAsc } from './eventSort';
import { INTRO_CARD_MAX_EVENTS, INTRO_CARD_MAX_GROUPS, INTRO_CARD_MAX_NAME_LENGTH, isValidProfileUrl } from './introCard';
import { SYNC_API_ORIGIN } from './syncOrigin';
import { isValidAvatarDataUrl } from './avatarImage';
import { pruneReceivedAvatars, putReceivedAvatar } from './receivedAvatarStore';
import type { ApiEvent } from '../types/events';

// 読み取った人の側(Issue #224): /card/{QR を出した日}/{コード} でカードを受け取り、もらったカードとして端末に残す。
// コードは期限(10分)が切れると別の人に使い回されることがあるので、端末では「日付＋コード」で見分ける。
// サーバーにはコードだけで聞く

export const RECEIVED_CARDS_PATH = '/cards';
export const RECEIVED_CARDS_STORAGE_KEY = 'yamanashi-event-hub.received-cards.v1';
export const MAX_RECEIVED_CARDS = 200;

// sync-backend のコードと同じ: 紛らわしい文字を抜いた31文字から作る6文字
const CODE_PATTERN = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;
const MAX_ID_LENGTH = 200;

// QR を出した日(日本時間)「20261231」
const DAY_PATTERN = /^(\d{4})(\d{2})(\d{2})$/;
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' });

export function formatCardDay(date: Date): string {
  return DAY_FORMAT.format(date).replace(/-/g, '');
}

// URL の日付。実在しない日付なら null
export function normalizeCardDay(input: string): string | null {
  const match = DAY_PATTERN.exec(input);
  if (!match) {
    return null;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? input : null;
}

export function buildReceivedCardPath(issuedOn: string, code: string): string {
  return `/card/${issuedOn}/${code}`;
}

// 端末でもらったカードを見分ける鍵(画像の置き場所でも使う)
export function receivedCardKey(card: { issuedOn: string; code: string }): string {
  return `${card.issuedOn}/${card.code}`;
}

// 手で入れたコード。小文字や前後の空白も受け付ける。形が違えば null
export function normalizeCardCode(input: string): string | null {
  const code = input.replace(/\s+/g, '').toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}

export type ReceivedCardContent = {
  name: string | null;
  profileUrl: string | null;
  // アイコンの画像(data: URL)。端末では localStorage でなく IndexedDB に置く(receivedAvatarStore.ts)
  avatar: string | null;
  groups: string[];
  events: string[];
  place: string | null;
};

export type ReceivedCard = Omit<ReceivedCardContent, 'avatar'> & {
  code: string;
  // QR を出した日「20261231」。前の版で残したカードには無いので、読むときにもらった日で補う
  issuedOn: string;
  // もらった日時(ISO 8601)
  receivedAt: string;
  // もらった場所の会の名前。カードを開いて API から取れたときに覚えておき、一覧で使う
  placeTitle?: string;
};

function isIdList(value: unknown, max: number): value is string[] {
  return Array.isArray(value) && value.length <= max
    && value.every((id) => typeof id === 'string' && id.length > 0 && id.length <= MAX_ID_LENGTH);
}

// サーバーから受け取った中身を確かめる。sync-backend でも確かめているが、表示する側でも確かめ直す
export function parseCardContent(value: unknown): ReceivedCardContent | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  if (data.version !== 1 || !isIdList(data.groups, INTRO_CARD_MAX_GROUPS) || !isIdList(data.events, INTRO_CARD_MAX_EVENTS)) {
    return null;
  }
  const name = typeof data.name === 'string' && Array.from(data.name).length <= INTRO_CARD_MAX_NAME_LENGTH ? data.name : null;
  const profileUrl = typeof data.profile_url === 'string' && isValidProfileUrl(data.profile_url) ? data.profile_url : null;
  const place = typeof data.place === 'string' && data.place.length > 0 && data.place.length <= MAX_ID_LENGTH ? data.place : null;
  const avatar = isValidAvatarDataUrl(data.avatar) ? data.avatar : null;
  return { name, profileUrl, avatar, groups: data.groups, events: data.events, place };
}

export type CardFetchResult =
  | { kind: 'found'; content: ReceivedCardContent }
  | { kind: 'not-found' }
  // 待てば読めるかもしれないもの: 回数の制限と、通信の失敗
  | { kind: 'retryable'; isRateLimited: boolean };

export async function fetchIntroCard(code: string): Promise<CardFetchResult> {
  if (!SYNC_API_ORIGIN) {
    return { kind: 'not-found' };
  }
  try {
    const res = await axios.get(`${SYNC_API_ORIGIN}/card/${encodeURIComponent(code)}`);
    const content = parseCardContent(res.data);
    return content ? { kind: 'found', content } : { kind: 'not-found' };
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    if (status === 404 || status === 400) {
      return { kind: 'not-found' };
    }
    return { kind: 'retryable', isRateLimited: status === 429 };
  }
}

// QR を出した直後は、まだほかの拠点に届いていないことがわずかにあるので、見つからなければ1回だけ聞き直す
export const CARD_REFETCH_DELAY_MS = 3000;

export async function fetchIntroCardWithRetry(code: string, wait: (ms: number) => Promise<void>): Promise<CardFetchResult> {
  const first = await fetchIntroCard(code);
  if (first.kind !== 'not-found') {
    return first;
  }
  await wait(CARD_REFETCH_DELAY_MS);
  return fetchIntroCard(code);
}

// 端末に残したもらったカード

function isReceivedCard(value: unknown): value is Omit<ReceivedCard, 'issuedOn'> & { issuedOn?: string } {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const card = value as Record<string, unknown>;
  return typeof card.code === 'string' && CODE_PATTERN.test(card.code)
    && (card.issuedOn === undefined || (typeof card.issuedOn === 'string' && normalizeCardDay(card.issuedOn) !== null))
    && typeof card.receivedAt === 'string' && !Number.isNaN(new Date(card.receivedAt).getTime())
    && (card.name === null || typeof card.name === 'string')
    && (card.profileUrl === null || (typeof card.profileUrl === 'string' && isValidProfileUrl(card.profileUrl)))
    && (card.place === null || typeof card.place === 'string')
    && (card.placeTitle === undefined || typeof card.placeTitle === 'string')
    && isIdList(card.groups, INTRO_CARD_MAX_GROUPS)
    && isIdList(card.events, INTRO_CARD_MAX_EVENTS);
}

// もらった時刻の新しい順
export function loadReceivedCards(): ReceivedCard[] {
  try {
    const raw = window.localStorage.getItem(RECEIVED_CARDS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.version !== 1 || !Array.isArray(parsed.cards)) {
      return [];
    }
    return (parsed.cards as unknown[]).filter(isReceivedCard)
      .map((card) => ({ ...card, issuedOn: card.issuedOn ?? formatCardDay(new Date(card.receivedAt)) }))
      .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());
  } catch {
    return [];
  }
}

function saveReceivedCards(cards: ReceivedCard[]): boolean {
  try {
    window.localStorage.setItem(RECEIVED_CARDS_STORAGE_KEY, JSON.stringify({ version: 1, cards }));
    return true;
  } catch {
    // 保存できなくても、開いているカードはそのまま見られる
    return false;
  }
}

export function findReceivedCard(issuedOn: string, code: string): ReceivedCard | null {
  return loadReceivedCards().find((card) => card.issuedOn === issuedOn && card.code === code) ?? null;
}

// 同じ日付＋コードは1件にまとめる(先にもらったときのものを残す)。200件を超えたら古いものから消す。
// 画像は IndexedDB に置き、消えたカードの画像もそこで消す
export function addReceivedCard(issuedOn: string, code: string, content: ReceivedCardContent, now: Date): ReceivedCard {
  const cards = loadReceivedCards();
  const existing = cards.find((card) => card.issuedOn === issuedOn && card.code === code);
  if (existing) {
    return existing;
  }
  const { avatar, ...rest } = content;
  const card: ReceivedCard = { ...rest, code, issuedOn, receivedAt: now.toISOString() };
  const next = [card, ...cards].slice(0, MAX_RECEIVED_CARDS);
  saveReceivedCards(next);
  const keepKeys = next.map(receivedCardKey);
  void (avatar ? putReceivedAvatar(receivedCardKey(card), avatar) : Promise.resolve()).then(() => pruneReceivedAvatars(keepKeys));
  return card;
}

// 別の端末から引き継いだもらった名刺を足す。同じ日付＋コードはこの端末にあるほうを残す。
// もらった時刻の新しい順に並べ直し、200件を超えたら古いものから消す。足した数を返す
// onAvatarsSaved は、画像を IndexedDB に置き終えたときに呼ぶ(画像は少し遅れて置かれるため)
export function importReceivedCards(items: { card: ReceivedCard; avatar: string | null }[], onAvatarsSaved?: () => void): number {
  const cards = loadReceivedCards();
  const known = new Set(cards.map(receivedCardKey));
  const added = items.filter(({ card }) => {
    const key = receivedCardKey(card);
    if (known.has(key)) {
      return false;
    }
    known.add(key);
    return true;
  });
  if (added.length === 0) {
    return 0;
  }
  const next = [...cards, ...added.map(({ card }) => card)]
    .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
    .slice(0, MAX_RECEIVED_CARDS);
  // 保存できなければ、取り込めた名刺は0枚として知らせる
  if (!saveReceivedCards(next)) {
    return 0;
  }
  const keepKeys = next.map(receivedCardKey);
  const keep = new Set(keepKeys);
  const avatars = added.filter(({ card, avatar }) => avatar && keep.has(receivedCardKey(card)));
  void Promise.all(avatars.map(({ card, avatar }) => putReceivedAvatar(receivedCardKey(card), avatar!)))
    .then(() => {
      if (avatars.length > 0) {
        onAvatarsSaved?.();
      }
      return pruneReceivedAvatars(keepKeys);
    });
  return added.filter(({ card }) => keep.has(receivedCardKey(card))).length;
}

export function setReceivedCardPlaceTitle(key: string, placeTitle: string) {
  const cards = loadReceivedCards();
  if (cards.some((card) => receivedCardKey(card) === key && card.placeTitle !== placeTitle)) {
    saveReceivedCards(cards.map((card) => (receivedCardKey(card) === key ? { ...card, placeTitle } : card)));
  }
}

export function removeReceivedCard(key: string) {
  const next = loadReceivedCards().filter((card) => receivedCardKey(card) !== key);
  saveReceivedCards(next);
  void pruneReceivedAvatars(next.map(receivedCardKey));
}

// 「次の会」: カードのコミュニティごとに、これからの会のうち一番近いもの。コミュニティの順に並べる
export function pickNextGroupEvents<T extends ApiEvent>(upcoming: T[], groupKeys: string[], now: Date, excludeUids: ReadonlySet<string> = new Set()): T[] {
  const sorted = upcoming.filter((event) => isFutureEvent(event, now) && !excludeUids.has(event.uid)).sort(sortByStartedAtAsc);
  return groupKeys
    .map((key) => sorted.find((event) => event.group_key === key))
    .filter((event): event is T => event !== undefined);
}

const RECEIVED_AT_FORMAT = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// 「12/30 21:40」
export function formatReceivedAt(receivedAt: string): string {
  return RECEIVED_AT_FORMAT.format(new Date(receivedAt));
}

// プロフィールのリンクの文字: 「github.com/yamanashi」
export function formatProfileLabel(profileUrl: string): string {
  const url = new URL(profileUrl);
  const path = url.pathname.replace(/\/+$/, '');
  return `${url.hostname.replace(/^www\./, '')}${path}`;
}
