import { beforeEach, describe, expect, it } from 'vitest';
import { RECAP_NAME_STORAGE_KEY, loadRecapName, normalizeRecapName, saveRecapName } from './recapNameStore';

describe('normalizeRecapName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeRecapName('  やまなし   太郎 ')).toBe('やまなし 太郎');
  });

  it('limits the length by characters', () => {
    expect(normalizeRecapName('🍇'.repeat(25))).toBe('🍇'.repeat(20));
  });
});

describe('recap name storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns an empty name when nothing is saved', () => {
    expect(loadRecapName()).toBe('');
  });

  it('saves and loads the normalized name', () => {
    saveRecapName(' @yamanashi ');
    expect(loadRecapName()).toBe('@yamanashi');
  });

  it('removes the entry when the name is cleared', () => {
    saveRecapName('やまなし');
    saveRecapName('  ');
    expect(window.localStorage.getItem(RECAP_NAME_STORAGE_KEY)).toBeNull();
  });
});
