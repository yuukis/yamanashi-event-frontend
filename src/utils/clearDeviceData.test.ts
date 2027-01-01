import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearDeviceData, hasDeviceData, reloadWhenClearedElsewhere, takeDeviceClearedFlag } from './clearDeviceData';
import { deleteReceivedAvatarDb } from './receivedAvatarStore';

vi.mock('./receivedAvatarStore', () => ({ deleteReceivedAvatarDb: vi.fn(async () => true) }));

describe('clearDeviceData', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('tells once that everything was cleared', async () => {
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', '{}');

    await expect(clearDeviceData()).resolves.toBe('done');
    expect(hasDeviceData()).toBe(false);
    expect(takeDeviceClearedFlag()).toBe('done');
    expect(takeDeviceClearedFlag()).toBeNull();
  });

  it('keeps the clear button usable when the avatars could not be deleted', async () => {
    vi.mocked(deleteReceivedAvatarDb).mockResolvedValueOnce(false);

    await expect(clearDeviceData()).resolves.toBe('avatarsLeft');
    expect(hasDeviceData()).toBe(true);
    expect(takeDeviceClearedFlag()).toBe('avatarsLeft');

    // もう一度消すと、やり直して印も消える
    await expect(clearDeviceData()).resolves.toBe('done');
    expect(hasDeviceData()).toBe(false);
  });

  it('leaves a signal for other tabs without keeping it', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    await clearDeviceData();

    expect(setItem).toHaveBeenCalledWith('yamanashi-event-hub.device-cleared-signal', expect.any(String));
    expect(window.localStorage.getItem('yamanashi-event-hub.device-cleared-signal')).toBeNull();
  });

  it('still clears localStorage when sessionStorage cannot even be read', async () => {
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', '{}');
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    await expect(clearDeviceData()).resolves.toBe('done');
    expect(window.localStorage.getItem('yamanashi-event-hub.intro-card.v1')).toBeNull();
  });
});

describe('hasDeviceData', () => {
  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('does not count empty records, the notification record, or other sites', () => {
    window.localStorage.setItem('yamanashi-event-hub.marked-events.v1', JSON.stringify({ version: 1, records: {} }));
    window.localStorage.setItem('yamanashi-event-hub.received-cards.v1', JSON.stringify({ version: 1, cards: [] }));
    window.localStorage.setItem('yamanashi-event-hub.recap-exclusions.v1', JSON.stringify({ version: 1, years: {} }));
    window.localStorage.setItem('yamanashi-event-hub.new-event-tracking.v1', JSON.stringify({ version: 1, seen: ['e1'] }));
    window.localStorage.setItem('other-site', 'keep');

    expect(hasDeviceData()).toBe(false);
  });

  it('counts records that cannot be read', () => {
    window.localStorage.setItem('yamanashi-event-hub.intro-card.v1', '{broken');

    expect(hasDeviceData()).toBe(true);
  });

  it('counts what is only in sessionStorage', () => {
    window.sessionStorage.setItem('yamanashi-event-hub.recap-return-year', '2026');

    expect(hasDeviceData()).toBe(true);
  });
});

describe('reloadWhenClearedElsewhere', () => {
  it('reloads only when another tab sent the signal', () => {
    const reload = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload });
    reloadWhenClearedElsewhere();

    window.dispatchEvent(new StorageEvent('storage', { key: 'yamanashi-event-hub.marked-events.v1', newValue: null }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'yamanashi-event-hub.device-cleared-signal', newValue: null }));
    expect(reload).not.toHaveBeenCalled();

    window.dispatchEvent(new StorageEvent('storage', { key: 'yamanashi-event-hub.device-cleared-signal', newValue: '1' }));
    expect(reload).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});
