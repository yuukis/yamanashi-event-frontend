import { describe, it, expect } from 'vitest';
import { buildDateAnchoredItems } from './eventListItems';
import { makeEvent } from '../test/fixtures';

describe('buildDateAnchoredItems', () => {
  it('anchors only the first event of each date', () => {
    const items = buildDateAnchoredItems([
      makeEvent({ uid: 'a', started_at: '2025-03-05T10:00:00+09:00' }),
      makeEvent({ uid: 'b', started_at: '2025-03-05T19:00:00+09:00' }),
      makeEvent({ uid: 'c', started_at: '2025-03-06T19:00:00+09:00' }),
    ]);

    expect(items.map((item) => item.anchorId)).toEqual(['date-20250305', undefined, 'date-20250306']);
    expect(items.map((item) => item.event.uid)).toEqual(['a', 'b', 'c']);
  });

  it('does not reuse a date anchor already placed in another list on the page', () => {
    const anchoredDateKeys = new Set<string>();
    buildDateAnchoredItems([makeEvent({ uid: 'future', started_at: '2025-03-05T19:00:00+09:00' })], anchoredDateKeys);

    const items = buildDateAnchoredItems([makeEvent({ uid: 'past', started_at: '2025-03-05T10:00:00+09:00' })], anchoredDateKeys);

    expect(items[0].anchorId).toBeUndefined();
  });
});
