import { afterEach, describe, it, expect, vi } from 'vitest';
import { getReceivedAvatars, pruneReceivedAvatars, putReceivedAvatar } from './receivedAvatarStore';

// jsdom には IndexedDB が無い。使えない端末(プライベートブラウズなど)と同じく、画像なしとして続けられること
describe('receivedAvatarStore without IndexedDB', () => {
  it('does not throw and returns no avatars', async () => {
    await expect(putReceivedAvatar('AAAAAA', 'data:image/jpeg;base64,/9j/')).resolves.toBeUndefined();
    await expect(getReceivedAvatars(['AAAAAA'])).resolves.toEqual(new Map());
    await expect(pruneReceivedAvatars([])).resolves.toBeUndefined();
  });
});

// 開く・消す処理が成功も失敗も知らせないまま止まるブラウザや、ほかのタブに消す処理が待たされているとき
describe('receivedAvatarStore when IndexedDB never answers', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function loadWithSilentIndexedDB() {
    vi.useFakeTimers();
    const open = vi.fn(() => ({}));
    vi.stubGlobal('indexedDB', { open, deleteDatabase: vi.fn(() => ({})) });
    vi.resetModules();
    return { store: await import('./receivedAvatarStore'), open };
  }

  it('gives up reading and goes on without avatars', async () => {
    const { store } = await loadWithSilentIndexedDB();
    const avatars = store.getReceivedAvatars(['AAAAAA']);
    await vi.advanceTimersByTimeAsync(store.AVATAR_READ_TIMEOUT_MS);
    await expect(avatars).resolves.toEqual(new Map());
  });

  it('keeps waiting to read what will be sent to another device', async () => {
    const { store } = await loadWithSilentIndexedDB();
    let isDone = false;
    void store.getReceivedAvatars(['AAAAAA'], { waitForAll: true }).then(() => { isDone = true; });
    await vi.advanceTimersByTimeAsync(store.AVATAR_READ_TIMEOUT_MS * 2);
    expect(isDone).toBe(false);
  });

  it('keeps waiting to write, so a received avatar is not thrown away', async () => {
    const { store } = await loadWithSilentIndexedDB();
    let isDone = false;
    void store.putReceivedAvatar('AAAAAA', 'data:image/jpeg;base64,/9j/').then(() => { isDone = true; });
    await vi.advanceTimersByTimeAsync(store.AVATAR_READ_TIMEOUT_MS * 2);
    expect(isDone).toBe(false);
  });

  it('tells that deleting did not finish, without keeping the caller waiting', async () => {
    const { store } = await loadWithSilentIndexedDB();
    const deleting = store.deleteReceivedAvatarDb();
    await vi.advanceTimersByTimeAsync(store.AVATAR_DELETE_TIMEOUT_MS);
    await expect(deleting).resolves.toBe(false);
  });

  it('does not keep the caller waiting when an opening in progress never finishes', async () => {
    const { store } = await loadWithSilentIndexedDB();
    void store.getReceivedAvatars(['AAAAAA']);
    const deleting = store.deleteReceivedAvatarDb();
    await vi.advanceTimersByTimeAsync(store.AVATAR_DELETE_TIMEOUT_MS * 2);
    await expect(deleting).resolves.toBe(false);
  });
});

describe('deleteReceivedAvatarDb', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function loadWithDeleteAnswering(event: 'onsuccess' | 'onerror' | 'onblocked') {
    vi.stubGlobal('indexedDB', {
      open: vi.fn(() => ({})),
      deleteDatabase: vi.fn(() => {
        const request: Record<string, (() => void) | undefined> = {};
        queueMicrotask(() => request[event]?.());
        return request;
      }),
    });
    vi.resetModules();
    return import('./receivedAvatarStore');
  }

  it('tells that deleting finished', async () => {
    const store = await loadWithDeleteAnswering('onsuccess');
    await expect(store.deleteReceivedAvatarDb()).resolves.toBe(true);
  });

  it('tells that deleting did not finish when it fails', async () => {
    const store = await loadWithDeleteAnswering('onerror');
    await expect(store.deleteReceivedAvatarDb()).resolves.toBe(false);
  });

  it('keeps waiting when blocked, and tells it did not finish only after the limit', async () => {
    vi.useFakeTimers();
    try {
      const store = await loadWithDeleteAnswering('onblocked');
      let result: boolean | null = null;
      void store.deleteReceivedAvatarDb().then((value) => { result = value; });
      await vi.advanceTimersByTimeAsync(store.AVATAR_DELETE_TIMEOUT_MS - 1);
      expect(result).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(result).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
