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

  it('gives up waiting and goes on without avatars, then tries again next time', async () => {
    const { store, open } = await loadWithSilentIndexedDB();
    const avatars = store.getReceivedAvatars(['AAAAAA']);
    await vi.advanceTimersByTimeAsync(store.AVATAR_DB_TIMEOUT_MS);
    await expect(avatars).resolves.toEqual(new Map());

    void store.getReceivedAvatars(['AAAAAA']);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('does not keep the caller waiting when deleting never finishes', async () => {
    const { store } = await loadWithSilentIndexedDB();
    const deleting = store.deleteReceivedAvatarDb();
    await vi.advanceTimersByTimeAsync(store.AVATAR_DB_TIMEOUT_MS);
    await expect(deleting).resolves.toBeUndefined();
  });

  it('does not keep the caller waiting when an opening in progress never finishes', async () => {
    const { store } = await loadWithSilentIndexedDB();
    void store.getReceivedAvatars(['AAAAAA']);
    const deleting = store.deleteReceivedAvatarDb();
    await vi.advanceTimersByTimeAsync(store.AVATAR_DB_TIMEOUT_MS * 2);
    await expect(deleting).resolves.toBeUndefined();
  });
});
