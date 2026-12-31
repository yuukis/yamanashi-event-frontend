import type { ApiEvent } from '../types/events';
import { getStartedMarkedEvents, sortCardEvents, type IntroCard } from './introCard';
import { isInPlaceWindow } from './introCardShare';
import type { ReceivedCard } from './introCardReceived';

// トップページのイベント名刺の入口(Issue #224)。上の札は自分の名刺へ、下の行はもらった名刺へ。
// 名刺を作ったかどうかと、もらった名刺があるかで、出す言葉と絵を変える

// 札の絵に並べる会の数
export const BANNER_MINI_EVENTS = 3;
// もらった名刺の行に重ねる顔の数
export const BANNER_FACES = 3;

export type BannerMiniEvent = { uid: string; date: string; title: string };

export type BannerCardState =
  | { kind: 'new'; events: BannerMiniEvent[] }
  | { kind: 'made'; name: string; avatar: string; events: BannerMiniEvent[]; livePlace: ApiEvent | null };

const MINI_DAY_FORMAT = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric' });

// 絵の中の小さな行なので、日付は「12/27」だけ
function toMiniEvents(events: ApiEvent[]): BannerMiniEvent[] {
  return events.slice(0, BANNER_MINI_EVENTS).map((event) => ({ uid: event.uid, date: MINI_DAY_FORMAT.format(new Date(event.started_at)), title: event.title }));
}

// ★を付けた会のうち、いま名刺を見せられる時間(開始1時間前〜終了6時間後)の会。
// 複数あれば開始の早いもの(見せる画面の候補と同じ向き)
export function findLiveMarkedEvent<T extends ApiEvent>(markedUids: ReadonlySet<string>, events: T[], now: Date): T | null {
  return events
    .filter((event) => markedUids.has(event.uid) && isInPlaceWindow(event, now))
    .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime())[0] ?? null;
}

// まだ作っていない人には、★を付けた最近の会(作ると最初に入る会)を絵に並べる。
// 作った人には、名刺に入れた会を並べる。どちらも、トップページで読めた会だけ
export function getBannerCardState(card: IntroCard | null, markedUids: ReadonlySet<string>, events: ApiEvent[], now: Date): BannerCardState {
  if (!card) {
    return { kind: 'new', events: toMiniEvents(getStartedMarkedEvents(markedUids, events, now)) };
  }
  return {
    kind: 'made',
    name: card.name,
    avatar: card.avatar,
    events: toMiniEvents(sortCardEvents(card.events, events)),
    livePlace: findLiveMarkedEvent(markedUids, events, now),
  };
}

// 「山梨 太郎の名刺」。なまえを入れずに作った人は「あなたの名刺」
export function getBannerCardOwner(name: string): string {
  return name.trim() || 'あなた';
}

// もらった名刺の行の2行目: 「最近: 山梨 太郎 · 12/27 甲斐国もくもく会 #34」。
// なまえの無い名刺は「なまえなし」(もらった名刺の一覧と同じ)、場所の会が分からなければ日付だけ
export function formatLatestReceived(card: ReceivedCard): string {
  const name = card.name?.trim() || 'なまえなし';
  const day = MINI_DAY_FORMAT.format(new Date(card.receivedAt));
  return `最近: ${name} · ${[day, card.placeTitle].filter(Boolean).join(' ')}`;
}
