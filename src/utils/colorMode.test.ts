import { describe, expect, it } from 'vitest';
import { getFixedColorMode, isLightOnlyPath } from './colorMode';

describe('isLightOnlyPath', () => {
  it('ウィジェットと年まとめはライト表示に固定する', () => {
    expect(isLightOnlyPath('/widget/events')).toBe(true);
    expect(isLightOnlyPath('/widget/groups/foo/next-event')).toBe(true);
    expect(isLightOnlyPath('/recap')).toBe(true);
    expect(isLightOnlyPath('/recap/2026')).toBe(true);
  });

  it('ほかのページは端末の設定に合わせる', () => {
    expect(isLightOnlyPath('/')).toBe(false);
    expect(isLightOnlyPath('/widgets')).toBe(false);
    expect(isLightOnlyPath('/events/2025')).toBe(false);
    expect(isLightOnlyPath('/groups/recapper')).toBe(false);
  });
});

describe('getFixedColorMode', () => {
  it('スライドモードは既定でダーク、?theme=light のときだけライトに固定する', () => {
    expect(getFixedColorMode('/slides')).toBe('dark');
    expect(getFixedColorMode('/slides/', '?interval=5')).toBe('dark');
    expect(getFixedColorMode('/slides', '?theme=light&interval=5')).toBe('light');
  });

  it('ウィジェットと年まとめはライト、ほかのページは固定しない', () => {
    expect(getFixedColorMode('/widget/events')).toBe('light');
    expect(getFixedColorMode('/recap/2026')).toBe('light');
    expect(getFixedColorMode('/')).toBeNull();
    expect(getFixedColorMode('/slideshow')).toBeNull();
  });
});
