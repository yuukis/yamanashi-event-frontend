import { describe, it, expect } from 'vitest';
import { getEventAnchorId } from './eventAnchors';
import { buildEmbeddedEventLink, buildEventCalendarPath, buildEventPagePath, getEventUidFromCalendarPath, getEventUidFromKey, getEventUidFromPath, isEventCalendarPath, isEventPagePath, resolveEventUidRedirect } from './eventPage';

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

describe('カレンダーに登録する .ics のURL', () => {
  it.each([
    [CONNPASS_UID, '/event/415940.ics'],
    [ARCHIVE_UID, '/event/yama-web-2015-01-10-001.ics'],
  ])('%s の .ics のURLを作り、もとの uid に戻せる', (uid, path) => {
    expect(buildEventCalendarPath(uid)).toBe(path);
    expect(isEventCalendarPath(path)).toBe(true);
    expect(getEventUidFromCalendarPath(path)).toBe(uid);
  });

  it('ページのないイベントには作らない', () => {
    expect(buildEventCalendarPath('abc@google.com')).toBeNull();
  });

  it.each(['/event/415940', '/event.ics', '/event/1/2.ics'])('%s には当てはまらない', (path) => {
    expect(isEventCalendarPath(path)).toBe(false);
  });
});

describe('uid を付けたURLの転送先', () => {
  it.each([
    [CONNPASS_UID, '/event/415940'],
    [ARCHIVE_UID, '/event/yama-web-2015-01-10-001'],
  ])('%s は、短いURLへ恒久的に転送する', (uid, path) => {
    for (const key of [uid, encodeURIComponent(uid), `${uid}/`]) {
      expect(resolveEventUidRedirect(`/event/${key}`)).toEqual({ path, status: 301 });
    }
  });

  it.each(['abc@google.com', 'a/b@example.com', '//evil.example@x', '123@yamanashi-event-archive'])('ページのない %s は、トップページのカードへ一時的に転送する', (uid) => {
    expect(resolveEventUidRedirect(`/event/${encodeURIComponent(uid)}`)).toEqual({ path: `/#${getEventAnchorId(uid)}`, status: 302 });
  });

  it.each(['/event/415940', '/event/yama-web-2015-01-10-001', '/event/%E3%81%82', '/event/%', '/events/2026', '/groups/a@b'])('%s は転送しない', (path) => {
    expect(resolveEventUidRedirect(path)).toBeNull();
  });
});

describe('buildEmbeddedEventLink', () => {
  it('イベントのページを作れるなら、元ページではなくこのサイトのイベントのページを指す', () => {
    expect(buildEmbeddedEventLink({ uid: CONNPASS_UID, event_url: 'https://kofu.connpass.com/event/415940/' })).toBe('https://hub.yamanashi.dev/event/415940');
    expect(buildEmbeddedEventLink({ uid: 'yama-web-2015-01-10-001@yamanashi-event-archive', event_url: '' })).toBe('https://hub.yamanashi.dev/event/yama-web-2015-01-10-001');
  });

  it('イベントのページを作れない uid は、元ページへ直接つなぐ', () => {
    expect(buildEmbeddedEventLink({ uid: 'event-1', event_url: 'https://example.com/event/1' })).toBe('https://example.com/event/1');
  });

  it('どちらも無ければ null(リンクにしない)', () => {
    expect(buildEmbeddedEventLink({ uid: 'event-1', event_url: '' })).toBeNull();
    expect(buildEmbeddedEventLink({ uid: 'event-1', event_url: null })).toBeNull();
  });
});
