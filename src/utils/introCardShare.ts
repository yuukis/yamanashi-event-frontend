import axios from 'axios';
import { isVisibleEvent } from './eventGroups';
import { sortByStartedAtAsc } from './eventSort';
import { isValidAvatarDataUrl } from './avatarImage';
import { isValidProfileUrl, normalizeIntroCardName, type IntroCard } from './introCard';
import { buildReceivedCardPath, formatCardDay } from './introCardReceived';
import { SITE_URL } from './site';
import { SYNC_API_ORIGIN as SYNC_ORIGIN } from './syncOrigin';
import type { ApiEvent } from '../types/events';

// 自己紹介カードを見せる(Issue #224): いま参加しているイベントを選び、sync-backend の
// POST /card でコードを受け取り、/card/{コード} の QR を出す。

export const INTRO_CARD_PATH = '/card';
// トップページの入口から、開催中の★の会を「いま参加しているイベント」の初めの選択として渡す
export const INTRO_CARD_PLACE_PARAM = 'place';

export function buildIntroCardPlacePath(placeUid: string): string {
  return `${INTRO_CARD_PATH}?${new URLSearchParams({ [INTRO_CARD_PLACE_PARAM]: placeUid })}`;
}

// sync-backend が使えない設定(別の地域のサイトなど)では、見せる機能を出さない
export function isIntroCardShareAvailable(): boolean {
  return Boolean(SYNC_ORIGIN);
}

// QR の URL。コードは使い回されることがあるので、QR を出した日も入れる(introCardReceived.ts)
export function buildIntroCardUrl(issuedOn: string, code: string): string {
  return `${SITE_URL}${buildReceivedCardPath(issuedOn, code)}`;
}

// sync-backend の POST /card に送る中身。無い項目は null にせず省く
export type IntroCardPayload = {
  version: 1;
  name?: string;
  profile_url?: string;
  // アイコンの画像(data: URL。WebP か JPEG)
  avatar?: string;
  groups: string[];
  events: string[];
  place?: string;
};

export function buildIntroCardPayload(card: IntroCard, placeUid: string | null): IntroCardPayload {
  const name = normalizeIntroCardName(card.name);
  return {
    version: 1,
    ...(name ? { name } : {}),
    ...(isValidProfileUrl(card.profileUrl) ? { profile_url: card.profileUrl } : {}),
    ...(isValidAvatarDataUrl(card.avatar) ? { avatar: card.avatar } : {}),
    groups: card.groups,
    events: card.events,
    ...(placeUid ? { place: placeUid } : {}),
  };
}

// issuedOn: QR を出した日(日本時間)「20261231」
export type IntroCardIssueResult = { code: string; issuedOn: string; expiresAt: string };

export class IntroCardIssueError extends Error {
  // 回数の制限(429)。待てば出せる
  readonly isRateLimited: boolean;

  constructor(isRateLimited: boolean) {
    super(isRateLimited ? 'rate-limited' : 'failed');
    this.isRateLimited = isRateLimited;
  }
}

// 期限(expiresAt)は、頼んだ時刻から10分として端末の時計で決める。サーバーの expires_at をそのまま使うと、
// 端末の時計がずれているとき、出した直後から期限切れに見えたり、10分より長く見えたりする。
// 頼んだ時刻から数えるので、サーバーの期限より少し早めに切れる側にずれる
export async function createIntroCardCode(payload: IntroCardPayload, requestedAt: number = Date.now()): Promise<IntroCardIssueResult> {
  let data: unknown;
  try {
    const res = await axios.post(`${SYNC_ORIGIN}/card`, payload);
    data = res.data;
  } catch (err) {
    throw new IntroCardIssueError(axios.isAxiosError(err) && err.response?.status === 429);
  }
  const candidate = data as { code?: unknown; expires_at?: unknown };
  if (typeof candidate.code !== 'string' || typeof candidate.expires_at !== 'string'
    || Number.isNaN(new Date(candidate.expires_at).getTime())) {
    throw new IntroCardIssueError(false);
  }
  return { code: candidate.code, issuedOn: formatCardDay(new Date(requestedAt)), expiresAt: new Date(requestedAt + INTRO_CARD_TTL_MS).toISOString() };
}

// もらった場所の候補の範囲。懇親会は本編の後で日付をまたぐこともあるため、日付ではなく時間で探す
const PLACE_BEFORE_START_MS = 60 * 60 * 1000;
const PLACE_AFTER_END_MS = 6 * 60 * 60 * 1000;
// 期間の長い会を出し続けない
const PLACE_MAX_DURATION_MS = 3 * 24 * 60 * 60 * 1000;

export type PlaceTiming = 'soon' | 'live' | 'ended';
export type PlaceCandidate<T extends ApiEvent> = { event: T; timing: PlaceTiming };

// もらった場所の会の時間(開始1時間前〜終了6時間後)のうちか。中止と3日を超える会は入らない。
// 見せる人の候補にも、読み取った人の「この会に☆」を出すかにも使う
export function isInPlaceWindow(event: ApiEvent, now: Date): boolean {
  const nowMs = now.getTime();
  const start = new Date(event.started_at).getTime();
  const end = new Date(event.ended_at).getTime();
  return isVisibleEvent(event)
    && end - start <= PLACE_MAX_DURATION_MS
    && nowMs >= start - PLACE_BEFORE_START_MS
    && nowMs <= end + PLACE_AFTER_END_MS;
}

// 候補はオンラインも含め、山梨全体から。開始時刻の早い順(サイトの「これから・開催中」と同じ向き)
export function getPlaceCandidates<T extends ApiEvent>(events: T[], now: Date): PlaceCandidate<T>[] {
  const nowMs = now.getTime();
  return events
    .filter((event) => isInPlaceWindow(event, now))
    .sort(sortByStartedAtAsc)
    .map((event) => {
      const start = new Date(event.started_at).getTime();
      const end = new Date(event.ended_at).getTime();
      const timing: PlaceTiming = nowMs < start ? 'soon' : nowMs <= end ? 'live' : 'ended';
      return { event, timing };
    });
}

// 残り時間「9:32」。過ぎていれば null
export function formatRemaining(expiresAt: string, now: Date): string | null {
  const remainingMs = new Date(expiresAt).getTime() - now.getTime();
  if (remainingMs <= 0) {
    return null;
  }
  const totalSeconds = Math.ceil(remainingMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

// QR が読める時間(sync-backend と同じ10分)
export const INTRO_CARD_TTL_MS = 10 * 60 * 1000;

// 残り時間の割合(0〜1)。残り時間の帯の長さに使う
export function getRemainingRatio(expiresAt: string, now: Date): number {
  const remainingMs = new Date(expiresAt).getTime() - now.getTime();
  return Math.min(1, Math.max(0, remainingMs / INTRO_CARD_TTL_MS));
}

const TIME_FORMAT = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });

// 候補の開始時刻(日本時間の「18:30」)。日付は、カードの会の日付と同じ字で別に出す
export function formatPlaceTime(startedAt: string): string {
  return TIME_FORMAT.format(new Date(startedAt));
}

// 開発サーバーでだけ、QR の URL をコンソールに出す。QR は本番の URL なので、手元で開ける URL も並べる
export function logIntroCardUrlForDev(issuedOn: string, code: string): void {
  if (import.meta.env.MODE !== 'development') {
    return;
  }
  console.log(`[イベント名刺] QR の URL: ${buildIntroCardUrl(issuedOn, code)}\n[イベント名刺] 手元で開く: ${window.location.origin}${buildReceivedCardPath(issuedOn, code)}`);
}
