import { describe, expect, it } from 'vitest';
import { makeEvent } from '../src/test/fixtures';
import { buildEventOgpPath, getEventOgpVersion, normalizeEventOgpVersion, parseEventOgpFile } from './eventOgp';

const event = makeEvent({ uid: 'event_415940@connpass.com', title: '忘年会2026', open_status: 'open' });

describe('buildEventOgpPath', () => {
  it('イベントのページと同じ番号を使う', () => {
    expect(buildEventOgpPath(event)).toMatch(/^\/ogp\/event\/415940\.jpg\?v=[0-9a-z]+$/);
    expect(buildEventOgpPath({ ...event, uid: 'yama-web-2015-01-10-001@yamanashi-event-archive' })).toContain('/yama-web-2015-01-10-001.jpg');
  });

  it('イベントのページを持たないイベントには作らない', () => {
    expect(buildEventOgpPath({ ...event, uid: 'abc@example.com' })).toBeNull();
  });
});

describe('getEventOgpVersion', () => {
  const version = getEventOgpVersion(event);

  it.each([
    { title: '忘年会2027' },
    { started_at: '2026-12-28T17:30:00+09:00' },
    { open_status: 'cancelled' },
    { place: '別の会場' },
    { image_url: 'https://media.connpass.com/new.png' },
  ])('画像に出る内容が変わると変わる: %o', (change) => {
    expect(getEventOgpVersion({ ...event, ...change })).not.toBe(version);
  });

  it('受付状況など、画像に出ない変更では変わらない', () => {
    expect(getEventOgpVersion({ ...event, open_status: 'close' })).toBe(version);
  });

  it('案内する版は、そのまま受け取れる形になっている', () => {
    expect(normalizeEventOgpVersion(version)).toBe(version);
  });
});

describe('parseEventOgpFile', () => {
  it('ファイル名からイベントを決める', () => {
    expect(parseEventOgpFile('415940.jpg')).toEqual({ key: '415940', uid: 'event_415940@connpass.com' });
    expect(parseEventOgpFile('a-1.jpg')?.uid).toBe('a-1@yamanashi-event-archive');
  });

  it.each(['415940.png', '../x.jpg', 'a.b.jpg', '.jpg', `${'a'.repeat(101)}.jpg`])('%s は受け付けない', (file) => {
    expect(parseEventOgpFile(file)).toBeNull();
  });
});

describe('normalizeEventOgpVersion', () => {
  it.each([null, '', 'ABC', 'a&b=c', '12345678'])('%s は捨てる', (version) => {
    expect(normalizeEventOgpVersion(version)).toBe('');
  });
});
