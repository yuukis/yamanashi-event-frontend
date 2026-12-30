import { describe, it, expect } from 'vitest';
import { AVATAR_BG_TOKENS, getAvatarBgToken, getAvatarInitial } from './introCardAvatar';

describe('getAvatarInitial', () => {
  it('returns the first visible character, upper-casing latin letters', () => {
    expect(getAvatarInitial('やまなし')).toBe('や');
    expect(getAvatarInitial(' yuki')).toBe('Y');
    expect(getAvatarInitial('👨‍👩‍👧 family')).toBe('👨‍👩‍👧');
  });

  it('returns null without a name', () => {
    expect(getAvatarInitial('')).toBeNull();
    expect(getAvatarInitial('   ')).toBeNull();
  });
});

describe('getAvatarBgToken', () => {
  it('always gives the same colour for the same name', () => {
    expect(getAvatarBgToken('やまなし')).toBe(getAvatarBgToken('やまなし'));
    expect(getAvatarBgToken(' やまなし ')).toBe(getAvatarBgToken('やまなし'));
    expect(AVATAR_BG_TOKENS).toContain(getAvatarBgToken('ふじ'));
  });

  it('spreads names over the colours', () => {
    const tokens = new Set(['やまなし', 'ふじ', 'こうふ', 'yuki', 'taro', 'hana', 'kai', 'ume'].map(getAvatarBgToken));
    expect(tokens.size).toBeGreaterThan(1);
  });
});
