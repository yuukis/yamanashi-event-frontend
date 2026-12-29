import { describe, it, expect } from 'vitest';
import { countMarkedEvents, filterEventsByUids, isMarkedFilterActive, replacePickedFilter, toggleMarkedFilter, clearMarkedFilter, withMarkedFilterParam } from './markedFilter';

describe('markedFilter', () => {
  it('reads the starred-only switch from the query', () => {
    expect(isMarkedFilterActive(new URLSearchParams('marked=1'))).toBe(true);
    expect(isMarkedFilterActive(new URLSearchParams('marked=0'))).toBe(false);
    expect(isMarkedFilterActive(new URLSearchParams('keyword=AI'))).toBe(false);
  });

  it('keeps the switch when another filter is picked', () => {
    expect(withMarkedFilterParam({ group: 'g' }, true)).toEqual({ group: 'g', marked: '1' });
    expect(withMarkedFilterParam({}, true)).toEqual({ marked: '1' });
    expect(withMarkedFilterParam({ area: 'kofu' }, false)).toEqual({ area: 'kofu' });
  });

  it('filters by uid only when a set is given', () => {
    const events = [{ uid: 'a' }, { uid: 'b' }];
    expect(filterEventsByUids(events, null)).toBe(events);
    expect(filterEventsByUids(events, new Set(['b']))).toEqual([{ uid: 'b' }]);
  });

  it('counts the starred events among the given ones', () => {
    expect(countMarkedEvents([{ uid: 'a' }, { uid: 'b' }], { b: {}, c: {} })).toBe(1);
  });
});

describe('markedFilter URL updates', () => {
  it('replaces the picked filter and keeps the starred-only switch from the current URL', () => {
    expect(replacePickedFilter(new URLSearchParams('keyword=React&marked=1'), { area: 'kofu' }).toString()).toBe('area=kofu&marked=1');
    expect(replacePickedFilter(new URLSearchParams('keyword=React'), {}).toString()).toBe('');
  });

  it('only removes the starred-only switch when it is cleared', () => {
    expect(clearMarkedFilter(new URLSearchParams('keyword=React&marked=1')).toString()).toBe('keyword=React');
    expect(clearMarkedFilter(new URLSearchParams('keyword=React')).toString()).toBe('keyword=React');
  });

  it('toggles only the starred-only switch', () => {
    expect(toggleMarkedFilter(new URLSearchParams('keyword=React')).toString()).toBe('keyword=React&marked=1');
    expect(toggleMarkedFilter(new URLSearchParams('keyword=React&marked=1')).toString()).toBe('keyword=React');
  });
});
