import { isValidAvatarDataUrl } from './avatarImage';
import { INTRO_CARD_MAX_EVENTS, INTRO_CARD_MAX_GROUPS, type IntroCard } from './introCard';

// 自分の自己紹介カード。端末の中だけに残す(★と同じ置き場所)
export const INTRO_CARD_STORAGE_KEY = 'yamanashi-event-hub.intro-card.v1';

// avatar は後から足した項目なので、無くても読む
type StoredIntroCard = Omit<IntroCard, 'avatar'> & { version: 1; avatar?: string };

function isStringArray(value: unknown, max?: number): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') && (max === undefined || value.length <= max);
}

function isValidStoredIntroCard(value: unknown): value is StoredIntroCard {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return candidate.version === 1
    && typeof candidate.name === 'string'
    && typeof candidate.profileUrl === 'string'
    && (candidate.avatar === undefined || candidate.avatar === '' || isValidAvatarDataUrl(candidate.avatar))
    && isStringArray(candidate.groups, INTRO_CARD_MAX_GROUPS)
    && isStringArray(candidate.events, INTRO_CARD_MAX_EVENTS)
    && isStringArray(candidate.seenMarkedUids);
}

// まだ作っていない(または読めない)ときは null
export function loadIntroCard(): IntroCard | null {
  try {
    const raw = window.localStorage.getItem(INTRO_CARD_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!isValidStoredIntroCard(parsed)) {
      return null;
    }
    const { name, profileUrl, avatar = '', groups, events, seenMarkedUids } = parsed;
    return { name, profileUrl, avatar, groups, events, seenMarkedUids };
  } catch {
    return null;
  }
}

export function saveIntroCard(card: IntroCard) {
  try {
    const stored: StoredIntroCard = { version: 1, ...card };
    window.localStorage.setItem(INTRO_CARD_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // 容量超過・プライベートブラウジングなどで保存できなくても、この画面では作れる
  }
}
