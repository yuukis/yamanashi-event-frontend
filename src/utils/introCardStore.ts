import { isValidAvatarDataUrl } from './avatarImage';
import { INTRO_CARD_MAX_EVENTS, INTRO_CARD_MAX_GROUPS, type IntroCard } from './introCard';

// 自分の自己紹介カード。端末の中だけに残す(★と同じ置き場所)
export const INTRO_CARD_STORAGE_KEY = 'yamanashi-event-hub.intro-card.v1';

// avatar は後から足した項目なので、無くても読む
type StoredIntroCard = Omit<IntroCard, 'avatar'> & { version: 1; avatar?: unknown };

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidStoredIntroCard(value: unknown): value is StoredIntroCard {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return candidate.version === 1
    && typeof candidate.name === 'string'
    && typeof candidate.profileUrl === 'string'
    && isStringArray(candidate.groups)
    && isStringArray(candidate.events)
    && isStringArray(candidate.seenMarkedUids);
}

// まだ作っていない(または読めない)ときは null。
// 画像が読めない(上限を変えたあとの古い画像など)・会やコミュニティが上限より多いときは、
// なまえなどほかの中身を残したまま、画像だけ外す・上限まで切り詰める
export function loadIntroCard(): IntroCard | null {
  try {
    const raw = window.localStorage.getItem(INTRO_CARD_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!isValidStoredIntroCard(parsed)) {
      return null;
    }
    const { name, profileUrl, avatar, groups, events, seenMarkedUids } = parsed;
    return {
      name,
      profileUrl,
      avatar: typeof avatar === 'string' && isValidAvatarDataUrl(avatar) ? avatar : '',
      groups: groups.slice(0, INTRO_CARD_MAX_GROUPS),
      events: events.slice(0, INTRO_CARD_MAX_EVENTS),
      seenMarkedUids,
    };
  } catch {
    return null;
  }
}

// 保存できたかを返す(引き継ぎで「取り込みました」と知らせてよいかに使う)
export function saveIntroCard(card: IntroCard): boolean {
  try {
    const stored: StoredIntroCard = { version: 1, ...card };
    window.localStorage.setItem(INTRO_CARD_STORAGE_KEY, JSON.stringify(stored));
    return true;
  } catch {
    // 容量超過・プライベートブラウジングなどで保存できなくても、この画面では作れる
    return false;
  }
}
