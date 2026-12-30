import { describe, it, expect, beforeEach } from 'vitest';
import { INTRO_CARD_STORAGE_KEY, loadIntroCard, saveIntroCard } from './introCardStore';

const CARD = { name: 'やまなし', profileUrl: 'https://github.com/yamanashi', avatar: '', groups: ['g1'], events: ['e1'], seenMarkedUids: ['e1'] };

describe('introCardStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns null before a card is made', () => {
    expect(loadIntroCard()).toBeNull();
  });

  it('saves and loads a card', () => {
    saveIntroCard(CARD);
    expect(loadIntroCard()).toEqual(CARD);
  });

  it('returns null for broken or unexpected data', () => {
    window.localStorage.setItem(INTRO_CARD_STORAGE_KEY, '{broken');
    expect(loadIntroCard()).toBeNull();
    window.localStorage.setItem(INTRO_CARD_STORAGE_KEY, JSON.stringify({ version: 2, ...CARD }));
    expect(loadIntroCard()).toBeNull();
    window.localStorage.setItem(INTRO_CARD_STORAGE_KEY, JSON.stringify({ version: 1, ...CARD, events: ['1', '2', '3', '4', '5', '6'] }));
    expect(loadIntroCard()).toBeNull();
  });
});
