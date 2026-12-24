import { describe, it, expect } from 'vitest';
import { getEventDescriptionYear } from './eventDescriptionYear';

describe('getEventDescriptionYear', () => {
  it('日本時間の元日の深夜に始まるイベントも、端末のタイムゾーンによらずその年にする', () => {
    expect(getEventDescriptionYear({ started_at: '2026-01-01T00:30:00+09:00' })).toBe(2026);
    expect(getEventDescriptionYear({ started_at: '2025-12-31T23:30:00+09:00' })).toBe(2025);
  });
});
