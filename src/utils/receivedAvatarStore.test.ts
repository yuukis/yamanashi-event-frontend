import { describe, it, expect } from 'vitest';
import { getReceivedAvatars, pruneReceivedAvatars, putReceivedAvatar } from './receivedAvatarStore';

// jsdom には IndexedDB が無い。使えない端末(プライベートブラウズなど)と同じく、画像なしとして続けられること
describe('receivedAvatarStore without IndexedDB', () => {
  it('does not throw and returns no avatars', async () => {
    await expect(putReceivedAvatar('AAAAAA', 'data:image/jpeg;base64,/9j/')).resolves.toBeUndefined();
    await expect(getReceivedAvatars(['AAAAAA'])).resolves.toEqual(new Map());
    await expect(pruneReceivedAvatars([])).resolves.toBeUndefined();
  });
});
