import { describe, it, expect } from 'vitest';
import { makeEvent } from '../test/fixtures';
import { buildEventIcs, buildGoogleCalendarUrl, buildOutlookCalendarUrl, getEventCalendarLocation } from './eventCalendar';

const event = makeEvent({
  uid: 'event_415940@connpass.com',
  title: '忘年会2026; LT, 交流会',
  event_url: 'https://techmujin.connpass.com/event/415940/',
  started_at: '2026-12-27T17:30:00+09:00',
  ended_at: '2026-12-27T19:30:00+09:00',
  place: '甲府市総合市民会館',
  address: '山梨県甲府市青沼3-5-44',
});
const NOW = new Date('2026-12-25T00:00:00Z');

describe('Google カレンダーへの登録', () => {
  it('日時を UTC で、説明に主催者のページとイベントのページを入れる', () => {
    const url = new URL(buildGoogleCalendarUrl(event)!);
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('忘年会2026; LT, 交流会');
    expect(url.searchParams.get('dates')).toBe('20261227T083000Z/20261227T103000Z');
    expect(url.searchParams.get('location')).toBe('甲府市総合市民会館 山梨県甲府市青沼3-5-44');
    const details = url.searchParams.get('details')!;
    expect(details).toContain('https://techmujin.connpass.com/event/415940/');
    expect(details).toContain('https://hub.yamanashi.dev/event/415940');
  });

  it('日時が読めないときは作らない', () => {
    expect(buildGoogleCalendarUrl(makeEvent({ started_at: 'invalid' }))).toBeNull();
  });
});

describe('Outlook への登録', () => {
  it('日時を UTC で渡す', () => {
    const url = new URL(buildOutlookCalendarUrl(event)!);
    expect(url.searchParams.get('subject')).toBe('忘年会2026; LT, 交流会');
    expect(url.searchParams.get('startdt')).toBe('2026-12-27T08:30:00Z');
    expect(url.searchParams.get('enddt')).toBe('2026-12-27T10:30:00Z');
  });
});

describe('会場', () => {
  it('住所が会場名に含まれるときは重ねない', () => {
    expect(getEventCalendarLocation(makeEvent({ place: '甲府市 山梨県甲府市丸の内1-1', address: '山梨県甲府市丸の内1-1' }))).toBe('甲府市 山梨県甲府市丸の内1-1');
  });

  it('オンラインは会場名、なければ「オンライン」', () => {
    expect(getEventCalendarLocation(makeEvent({ place: 'オンライン' }))).toBe('オンライン');
  });
});

describe('.ics', () => {
  const ics = buildEventIcs(event, NOW)!;
  const unfolded = ics.replace(/\r\n /g, '');

  it('改行は CRLF で、1件の予定を書く', () => {
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.split('\r\n').filter((line) => line && !line.startsWith(' ')).slice(0, 6)).toEqual([
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yamanashi Developer Hub//Event//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    ]);
    expect(unfolded).toContain('UID:event_415940@connpass.com\r\n');
    expect(unfolded).toContain('DTSTAMP:20261225T000000Z\r\n');
    expect(unfolded).toContain('DTSTART:20261227T083000Z\r\n');
    expect(unfolded).toContain('DTEND:20261227T103000Z\r\n');
    expect(unfolded).toContain('URL:https://techmujin.connpass.com/event/415940/\r\n');
    expect(unfolded).not.toContain('STATUS:CANCELLED');
  });

  it('区切りの文字と改行をエスケープする', () => {
    expect(unfolded).toContain('SUMMARY:忘年会2026\\; LT\\, 交流会\r\n');
    expect(unfolded).toMatch(/DESCRIPTION:[^\r\n]*\\n[^\r\n]*\r\n/);
  });

  it('長い行は、文字を壊さずに 75 オクテットで折り返す', () => {
    const encoder = new TextEncoder();
    const long = buildEventIcs(makeEvent({ title: 'あ'.repeat(100) }), NOW)!;
    const lines = long.split('\r\n');
    expect(lines.every((line) => encoder.encode(line).length <= 75)).toBe(true);
    expect(long.replace(/\r\n /g, '')).toContain(`SUMMARY:${'あ'.repeat(100)}\r\n`);
  });

  it('中止のイベントは中止と書く', () => {
    expect(buildEventIcs(makeEvent({ open_status: 'cancelled' }), NOW)).toContain('STATUS:CANCELLED\r\n');
  });

  it('始まりの日時が読めないときは作らない', () => {
    expect(buildEventIcs(makeEvent({ started_at: 'invalid' }), NOW)).toBeNull();
  });

  it.each([
    ['読めない', 'invalid'],
    ['始まりと同じ', '2026-12-27T17:30:00+09:00'],
    ['始まりより前', '2026-12-27T17:00:00+09:00'],
  ])('終わりの日時が%sときは、始まりの 30 分後にする', (_name, endedAt) => {
    const ics = buildEventIcs({ ...event, ended_at: endedAt }, NOW)!;
    expect(ics).toContain('DTSTART:20261227T083000Z\r\n');
    expect(ics).toContain('DTEND:20261227T090000Z\r\n');
    expect(new URL(buildGoogleCalendarUrl({ ...event, ended_at: endedAt })!).searchParams.get('dates')).toBe('20261227T083000Z/20261227T090000Z');
  });

  it('主催者のページの URL がないときは、URL も案内も書かない', () => {
    const ics = buildEventIcs({ ...event, event_url: '' }, NOW)!.replace(/\r\n /g, '');
    expect(ics).not.toMatch(/^URL:/m);
    expect(ics).not.toContain('主催者のページ');
    expect(ics).toContain('DESCRIPTION:Yamanashi Developer Hub: https://hub.yamanashi.dev/event/415940\r\n');
    expect(new URL(buildGoogleCalendarUrl({ ...event, event_url: '' })!).searchParams.get('details')).toBe('Yamanashi Developer Hub: https://hub.yamanashi.dev/event/415940');
  });

  it('主催者のページもイベントのページもないときは、説明を書かない', () => {
    expect(buildEventIcs(makeEvent({ event_url: '' }), NOW)).not.toContain('DESCRIPTION:');
  });
});
