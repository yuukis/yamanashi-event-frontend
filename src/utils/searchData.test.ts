import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSearchData, SEARCH_DATA_MAX_AGE_MS } from './searchData';
import { fetchAllEvents, fetchGroups } from './api';
import { makeEvent, makeGroup } from '../test/fixtures';

vi.mock('./api', () => ({ fetchAllEvents: vi.fn(), fetchGroups: vi.fn(), GROUPS_SUMMARY_FIELDS: 'key' }));

describe('loadSearchData', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    sessionStorage.clear();
    vi.mocked(fetchAllEvents).mockReset().mockResolvedValue([makeEvent()]);
    vi.mocked(fetchGroups).mockReset().mockResolvedValue([makeGroup()]);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('10分の間は取り直さず、過ぎたら取り直す', async () => {
    const first = await loadSearchData();
    expect(await loadSearchData()).toEqual(first);
    expect(fetchAllEvents).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + SEARCH_DATA_MAX_AGE_MS);
    await loadSearchData();
    expect(fetchAllEvents).toHaveBeenCalledTimes(2);
  });

  it('コミュニティのキーワードも取る', async () => {
    await loadSearchData();
    expect(fetchGroups).toHaveBeenCalledWith('key,keywords');
  });

  it('保存した内容が壊れていれば取り直す', async () => {
    sessionStorage.setItem('site-search-data', '{');
    expect((await loadSearchData()).events).toHaveLength(1);
  });

  it('保存できなくても結果を返す', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    expect((await loadSearchData()).groups).toHaveLength(1);
  });

  it('取得に失敗したら保存せず、次は取り直す', async () => {
    vi.mocked(fetchAllEvents).mockRejectedValueOnce(new Error('down'));
    await expect(loadSearchData()).rejects.toThrow('down');
    expect((await loadSearchData()).events).toHaveLength(1);
  });
});
