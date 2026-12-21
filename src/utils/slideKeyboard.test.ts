import { describe, it, expect } from 'vitest';
import { getSlideKeyAction } from './slideKeyboard';

function key(keyName: string, overrides: Partial<Parameters<typeof getSlideKeyAction>[0]> = {}) {
  return getSlideKeyAction({
    key: keyName,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    target: document.body,
    ...overrides,
  });
}

describe('getSlideKeyAction', () => {
  it('maps arrows and presenter-remote keys to moving between slides', () => {
    expect(key('ArrowRight')).toBe('next');
    expect(key('PageDown')).toBe('next');
    expect(key('ArrowLeft')).toBe('prev');
    expect(key('PageUp')).toBe('prev');
  });

  it('maps Space to pause and F to fullscreen', () => {
    expect(key(' ')).toBe('togglePause');
    expect(key('f')).toBe('toggleFullscreen');
    expect(key('F')).toBe('toggleFullscreen');
  });

  it('ignores keys held down for Space and F, but keeps moving with held arrows', () => {
    expect(key(' ', { repeat: true })).toBeNull();
    expect(key('f', { repeat: true })).toBeNull();
    expect(key('ArrowRight', { repeat: true })).toBe('next');
  });

  it('leaves browser shortcuts alone', () => {
    expect(key('f', { ctrlKey: true })).toBeNull();
    expect(key('ArrowLeft', { metaKey: true })).toBeNull();
    expect(key('ArrowRight', { altKey: true })).toBeNull();
  });

  it('toggles pause with Space even when a link has focus', () => {
    const link = document.createElement('a');
    link.href = 'https://example.com/';
    expect(key(' ', { target: link })).toBe('togglePause');
  });

  it('lets a focused button handle Space itself', () => {
    const button = document.createElement('button');
    expect(key(' ', { target: button })).toBeNull();
    expect(key('ArrowRight', { target: button })).toBe('next');
  });

  it('ignores other keys', () => {
    expect(key('Enter')).toBeNull();
    expect(key('a')).toBeNull();
  });
});
