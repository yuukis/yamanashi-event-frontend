import { describe, it, expect } from 'vitest';
import { buildEventPagePath, getEventUidFromKey, getEventUidFromPath, isEventPagePath } from './eventPage';

const CONNPASS_UID = 'event_415940@connpass.com';
const ARCHIVE_UID = 'yama-web-2015-01-10-001@yamanashi-event-archive';

describe('イベントのページのURL', () => {
  it.each([
    [CONNPASS_UID, '/event/415940'],
    [ARCHIVE_UID, '/event/yama-web-2015-01-10-001'],
  ])('%s を短いURLにし、もとの uid に戻せる', (uid, path) => {
    expect(buildEventPagePath(uid)).toBe(path);
    expect(getEventUidFromPath(path)).toBe(uid);
    expect(getEventUidFromPath(`${path}/`)).toBe(uid);
  });

  it('もとに戻せない形の uid は、URLを作らない', () => {
    expect(buildEventPagePath('abc@google.com')).toBeNull();
    expect(buildEventPagePath('123@yamanashi-event-archive')).toBeNull();
  });

  it('使えない文字を含むURLは、uid にしない', () => {
    expect(getEventUidFromKey('a b')).toBeNull();
    expect(getEventUidFromPath('/event/%E3%81%82')).toBeNull();
    expect(isEventPagePath('/event/%E3%81%82')).toBe(true);
  });

  it('ほかのページのURLには当てはまらない', () => {
    expect(isEventPagePath('/events/2026')).toBe(false);
    expect(isEventPagePath('/event/1/2')).toBe(false);
  });
});
