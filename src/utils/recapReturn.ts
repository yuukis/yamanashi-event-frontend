export const RECAP_RETURN_PARAM = 'from';
export const RECAP_RETURN_VALUE = 'recap';

const STORAGE_KEY = 'yamanashi-event-hub.recap-return-year';

export function buildRecapMarkingPath(year: number): string {
  return `/events/${year}?${RECAP_RETURN_PARAM}=${RECAP_RETURN_VALUE}`;
}

export function getRecapReturnYear(): number | null {
  try {
    const value = window.sessionStorage.getItem(STORAGE_KEY);
    const year = value ? parseInt(value, 10) : NaN;
    return Number.isNaN(year) ? null : year;
  } catch {
    return null;
  }
}

export function setRecapReturnYear(year: number): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, String(year));
  } catch {
    return;
  }
}

export function clearRecapReturnYear(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}
