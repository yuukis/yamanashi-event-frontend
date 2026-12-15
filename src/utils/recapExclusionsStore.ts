export const RECAP_EXCLUSIONS_STORAGE_KEY = 'yamanashi-event-hub.recap-exclusions.v1';

type RecapExclusionsData = {
  version: 1;
  years: Record<string, string[]>;
};

function isValidRecapExclusionsData(value: unknown): value is RecapExclusionsData {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return candidate.version === 1
    && typeof candidate.years === 'object' && candidate.years !== null && !Array.isArray(candidate.years)
    && Object.values(candidate.years).every((uids) => Array.isArray(uids) && uids.every((uid) => typeof uid === 'string'));
}

function load(): RecapExclusionsData {
  try {
    const raw = window.localStorage.getItem(RECAP_EXCLUSIONS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return isValidRecapExclusionsData(parsed) ? parsed : { version: 1, years: {} };
  } catch {
    return { version: 1, years: {} };
  }
}

export function loadRecapExclusions(year: number): Set<string> {
  return new Set(load().years[String(year)] ?? []);
}

export function saveRecapExclusions(year: number, uids: Set<string>): void {
  const data = load();
  const years = { ...data.years };
  if (uids.size === 0) {
    delete years[String(year)];
  } else {
    years[String(year)] = [...uids];
  }
  try {
    window.localStorage.setItem(RECAP_EXCLUSIONS_STORAGE_KEY, JSON.stringify({ version: 1, years }));
  } catch {
    // 書き込み失敗時はこのセッション内の選択状態のみ保持する
  }
}
