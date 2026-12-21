import { describe, it, expect } from 'vitest';
import { getSlideTapAction } from './slideTap';

const base = { left: 100, width: 900, pointerType: 'touch', target: null };

describe('getSlideTapAction', () => {
  it('goes back on the left third and forward on the rest', () => {
    expect(getSlideTapAction({ ...base, clientX: 100 })).toBe('prev');
    expect(getSlideTapAction({ ...base, clientX: 399 })).toBe('prev');
    expect(getSlideTapAction({ ...base, clientX: 400 })).toBe('next');
    expect(getSlideTapAction({ ...base, clientX: 999 })).toBe('next');
  });

  it('works with a pen as well as a finger', () => {
    expect(getSlideTapAction({ ...base, clientX: 900, pointerType: 'pen' })).toBe('next');
  });

  it('does not turn the slide on a mouse click', () => {
    expect(getSlideTapAction({ ...base, clientX: 900, pointerType: 'mouse' })).toBeNull();
    expect(getSlideTapAction({ ...base, clientX: 900, pointerType: null })).toBeNull();
  });

  it('leaves taps on links and buttons to them', () => {
    const link = document.createElement('a');
    link.href = 'https://example.com/';
    const inner = document.createElement('span');
    link.append(inner);
    expect(getSlideTapAction({ ...base, clientX: 900, target: inner })).toBeNull();
    expect(getSlideTapAction({ ...base, clientX: 900, target: document.createElement('button') })).toBeNull();
  });
});
