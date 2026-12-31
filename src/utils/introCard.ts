import { isVisibleEvent } from './eventGroups';
import { sortByStartedAtDesc } from './eventSort';
import type { ApiEvent } from '../types/events';

// 自己紹介カード(Issue #224)の中身と、その決まり。
// 上限は sync-backend の POST /card の確かめと合わせる。
export const INTRO_CARD_MAX_EVENTS = 5;
export const INTRO_CARD_MAX_GROUPS = 5;
export const INTRO_CARD_MAX_NAME_LENGTH = 20;
export const INTRO_CARD_MAX_PROFILE_URL_LENGTH = 200;

export type IntroCard = {
  name: string;
  profileUrl: string;
  // アイコンの画像(data: URL)。無ければ空文字(avatarImage.ts)
  avatar: string;
  // よく行くコミュニティの group_key(本人が選んだ順)
  groups: string[];
  // 最近参加したイベントの uid
  events: string[];
  // 前に保存したとき、★が付いていて開催が始まっていた会。次に開いたとき、これに無い★の会を
  // 「新しい★」として足す。★を付けた時刻では比べない(前もって★を付けてから参加する人が多い)
  seenMarkedUids: string[];
};

export const EMPTY_INTRO_CARD: IntroCard = { name: '', profileUrl: '', avatar: '', groups: [], events: [], seenMarkedUids: [] };

// sync-backend が受け付けない見えない文字(制御文字・文字の向きを変える文字など)。
// SNS のプロフィールからコピーしたなまえに混ざることがあり、入っていると QR を出せない
const UNSAFE_TEXT_CHARS = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu;
const HAS_UNSAFE_TEXT_CHAR = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}]/u;

// sync-backend が受け付けない見えない文字を除く(会の名前など、ほかから来た文字を送る前に使う)
export function stripUnsafeText(value: string): string {
  return value.replace(UNSAFE_TEXT_CHARS, '');
}

export function hasUnsafeText(value: string): boolean {
  return HAS_UNSAFE_TEXT_CHAR.test(value);
}

// なまえはコードポイントで数える(sync-backend と同じ)。空白はまとめ、見えない文字は除く
export function normalizeIntroCardName(value: string): string {
  return Array.from(value.replace(/\s+/g, ' ').replace(UNSAFE_TEXT_CHARS, '').trim()).slice(0, INTRO_CARD_MAX_NAME_LENGTH).join('');
}

// 入力中の値を、上限の長さで切る。見えない文字(改行を含む)は除く。前後の空白は入力中には消さない
export function limitIntroCardNameInput(value: string): string {
  return Array.from(value.replace(UNSAFE_TEXT_CHARS, '')).slice(0, INTRO_CARD_MAX_NAME_LENGTH).join('');
}

// sync-backend が受け付ける形と同じ: https で始まる200文字まで。ユーザー名・パスワード・空白・
// バックスラッシュ・見えない文字を含むもの、ホスト名がないものは受け付けない
export function isValidProfileUrl(value: string): boolean {
  if (value.length === 0 || value.length > INTRO_CARD_MAX_PROFILE_URL_LENGTH) {
    return false;
  }
  if (!/^https:\/\/[^/?#]/i.test(value) || /[\s\\]/.test(value) || HAS_UNSAFE_TEXT_CHAR.test(value)) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

// ★の会のうち、カードに入れられるもの: 中止でなく、開催が始まっているもの
export function getStartedMarkedEvents<T extends ApiEvent>(markedUids: ReadonlySet<string>, events: T[], now: Date): T[] {
  return events
    .filter((event) => markedUids.has(event.uid) && isVisibleEvent(event) && new Date(event.started_at).getTime() <= now.getTime())
    .sort(sortByStartedAtDesc);
}

// 会のコミュニティを、件数の多い順に。同じ件数なら、新しい会のコミュニティを先にする
function rankGroupsByEvents(events: ApiEvent[]): string[] {
  const counts = new Map<string, number>();
  events.forEach((event) => {
    if (event.group_key) {
      counts.set(event.group_key, (counts.get(event.group_key) ?? 0) + 1);
    }
  });
  // Map は最初に出てきた順を保つ。events は新しい順なので、安定ソートで同数のときの順が決まる
  return [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
}

// はじめて作るときのカード: ★を付けた会の直近5件と、そのコミュニティ(件数の多い順)。
// ★が無ければ空から始める。
export function buildInitialIntroCard(markedUids: ReadonlySet<string>, events: ApiEvent[], now: Date): IntroCard {
  const started = getStartedMarkedEvents(markedUids, events, now);
  const chosen = started.slice(0, INTRO_CARD_MAX_EVENTS);
  return {
    ...EMPTY_INTRO_CARD,
    events: chosen.map((event) => event.uid),
    groups: rankGroupsByEvents(chosen).slice(0, INTRO_CARD_MAX_GROUPS),
    seenMarkedUids: started.map((event) => event.uid),
  };
}

// 2回目から: 前の中身に、新しい★の会を足す。会の日付の新しい順で5件を超えた分は、古い会から外す。
// コミュニティは変えない。前に外した会は seenMarkedUids に入っているので戻らない。
// 一覧に見つからない会(取得できなかった会)は、外さずに後ろへ回す。
export function applyNewMarkedEvents(card: IntroCard, markedUids: ReadonlySet<string>, events: ApiEvent[], now: Date): IntroCard {
  const started = getStartedMarkedEvents(markedUids, events, now);
  const seen = new Set(card.seenMarkedUids);
  const added = started.filter((event) => !seen.has(event.uid) && !card.events.includes(event.uid));
  const seenMarkedUids = [...new Set([...card.seenMarkedUids, ...started.map((event) => event.uid)])];
  if (added.length === 0) {
    return seenMarkedUids.length === card.seenMarkedUids.length ? card : { ...card, seenMarkedUids };
  }
  const byUid = new Map(events.map((event) => [event.uid, event]));
  const merged = [...card.events, ...added.map((event) => event.uid)];
  const known = merged.filter((uid) => byUid.has(uid))
    .sort((a, b) => sortByStartedAtDesc(byUid.get(a)!, byUid.get(b)!));
  const unknown = merged.filter((uid) => !byUid.has(uid));
  return { ...card, events: [...known, ...unknown].slice(0, INTRO_CARD_MAX_EVENTS), seenMarkedUids };
}

// 会の一覧に見つからない会・コミュニティ(消えた会など)を外す。画面に出せないまま上限の枠を使い、
// 外すこともできず、送る中身にも入ってしまうため。変わらなければ同じ card を返す。
// 一覧そのものが空のとき(取れなかったときなど)は、その種類は外さない
export function dropUnknownCardItems(card: IntroCard, eventUids: ReadonlySet<string>, groupKeys: ReadonlySet<string>): IntroCard {
  const events = eventUids.size === 0 ? card.events : card.events.filter((uid) => eventUids.has(uid));
  const groups = groupKeys.size === 0 ? card.groups : card.groups.filter((key) => groupKeys.has(key));
  return events.length === card.events.length && groups.length === card.groups.length ? card : { ...card, events, groups };
}

// 足す・外すを切り替える。上限に達していれば足さない
export function toggleLimited(list: string[], id: string, max: number): string[] {
  if (list.includes(id)) {
    return list.filter((item) => item !== id);
  }
  return list.length < max ? [...list, id] : list;
}

// カードに並べる会の順: 日付の新しい順
export function sortCardEvents<T extends ApiEvent>(uids: string[], events: T[]): T[] {
  const byUid = new Map(events.map((event) => [event.uid, event]));
  return uids.map((uid) => byUid.get(uid)).filter((event): event is T => event !== undefined).sort(sortByStartedAtDesc);
}

const CARD_DATE_FORMAT = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric' });
const CARD_WEEKDAY_FORMAT = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', weekday: 'short' });

// カードの会の日付。「2026/12/12」と曜日「土」
export function formatCardEventDate(startedAt: string): { date: string; dayOfWeek: string } {
  const date = new Date(startedAt);
  return { date: CARD_DATE_FORMAT.format(date), dayOfWeek: CARD_WEEKDAY_FORMAT.format(date) };
}

// カードの会の日付を、トップページのイベントカードと同じ組み方にするための部品。
// 年は、今年でないときだけ出す(イベントカードと同じ)
export function getCardEventDateParts(startedAt: string, now: Date): { year: string | null; month: string; day: string; dayOfWeek: string } {
  const parts = CARD_DATE_FORMAT.formatToParts(new Date(startedAt));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const nowYear = CARD_DATE_FORMAT.formatToParts(now).find((part) => part.type === 'year')?.value;
  const year = get('year');
  return { year: year === nowYear ? null : year, month: get('month'), day: get('day'), dayOfWeek: CARD_WEEKDAY_FORMAT.format(new Date(startedAt)) };
}
