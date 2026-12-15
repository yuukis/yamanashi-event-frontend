export const RECAP_NAME_STORAGE_KEY = 'yamanashi-event-hub.recap-name.v1';
export const MAX_RECAP_NAME_LENGTH = 20;

export function normalizeRecapName(value: string): string {
  return Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, MAX_RECAP_NAME_LENGTH).join('');
}

export function loadRecapName(): string {
  try {
    return normalizeRecapName(window.localStorage.getItem(RECAP_NAME_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

export function saveRecapName(name: string) {
  try {
    const normalized = normalizeRecapName(name);
    if (normalized) {
      window.localStorage.setItem(RECAP_NAME_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(RECAP_NAME_STORAGE_KEY);
    }
  } catch {
    return;
  }
}
