import { describe, expect, it } from 'vitest';
import { isLightOnlyPath } from './colorMode';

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
