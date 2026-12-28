import { getEventArea } from './eventAreas';
import { isVisibleEvent } from './eventGroups';
import { buildEventPageUrl } from './eventPage';
import type { ApiEvent } from '../types/events';
import { SITE_NAME } from './site';

// 1件のイベントを自分のカレンダーに登録するためのリンクと .ics。Cloudflare Pages Functions からも使う。
// サイト全体の購読(/event.ics)とは別のもの。

const GOOGLE_CALENDAR_TEMPLATE_URL = 'https://calendar.google.com/calendar/render';
const OUTLOOK_CALENDAR_COMPOSE_URL = 'https://outlook.live.com/calendar/0/deeplink/compose';
const ICS_PRODID = `-//${SITE_NAME}//Event//JA`;
// 終わりの時刻がないときの長さ。始まりと同じにすると、長さ 0 の予定を受け付けないカレンダーがある
const DEFAULT_DURATION_MS = 30 * 60 * 1000;
// RFC 5545: 1行は改行を除いて 75 オクテットまで
const ICS_MAX_LINE_OCTETS = 75;

type EventPeriod = { start: Date; end: Date };

function getEventPeriod(event: ApiEvent): EventPeriod | null {
  const start = new Date(event.started_at);
  if (Number.isNaN(start.getTime())) {
    return null;
  }
  // 終わりが読めない・始まりより後でないときは、画面の表示(「17:30〜」)と同じく終わりがないものとして、
  // 始まりの 30 分後にしておく
  const end = new Date(event.ended_at);
  const hasEnd = !Number.isNaN(end.getTime()) && end.getTime() > start.getTime();
  return { start, end: hasEnd ? end : new Date(start.getTime() + DEFAULT_DURATION_MS) };
}

// 20260110T010000Z
function formatUtcBasic(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[-:]/g, '');
}

// 2026-01-10T01:00:00Z
function formatUtcExtended(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function getEventCalendarLocation(event: ApiEvent): string {
  if (getEventArea(event) === 'online') {
    return event.place || 'オンライン';
  }
  const place = event.place ?? '';
  const address = event.address && !place.includes(event.address) ? event.address : '';
  return [place, address].filter(Boolean).join(' ');
}

// 説明文はコピーしない。申し込みと最新の情報は、主催者のページで見てもらう。
// 主催者のページの URL は、http/https でないと取り込むときに空にしているので、そのときは案内しない
export function getEventCalendarDescription(event: ApiEvent): string {
  const paragraphs: string[] = [];
  if (event.event_url) {
    paragraphs.push(`申し込みと最新の情報は、主催者のページで確認できます。\n${event.event_url}`);
  }
  const pageUrl = buildEventPageUrl(event.uid);
  if (pageUrl) {
    paragraphs.push(`${SITE_NAME}: ${pageUrl}`);
  }
  return paragraphs.join('\n\n');
}

export function buildGoogleCalendarUrl(event: ApiEvent): string | null {
  const period = getEventPeriod(event);
  if (!period) {
    return null;
  }
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${formatUtcBasic(period.start)}/${formatUtcBasic(period.end)}`,
    details: getEventCalendarDescription(event),
    location: getEventCalendarLocation(event),
  });
  return `${GOOGLE_CALENDAR_TEMPLATE_URL}?${params}`;
}

export function buildOutlookCalendarUrl(event: ApiEvent): string | null {
  const period = getEventPeriod(event);
  if (!period) {
    return null;
  }
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: event.title,
    startdt: formatUtcExtended(period.start),
    enddt: formatUtcExtended(period.end),
    body: getEventCalendarDescription(event),
    location: getEventCalendarLocation(event),
  });
  return `${OUTLOOK_CALENDAR_COMPOSE_URL}?${params}`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

// 75 オクテットを超える行は、文字の途中で切らずに折り返す。続きの行は空白で始める
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let currentOctets = 0;
  for (const char of line) {
    const octets = encoder.encode(char).length;
    // 2行目からは先頭の空白の1オクテットぶん短くなる
    const limit = parts.length === 0 ? ICS_MAX_LINE_OCTETS : ICS_MAX_LINE_OCTETS - 1;
    if (currentOctets + octets > limit) {
      parts.push(current);
      current = '';
      currentOctets = 0;
    }
    current += char;
    currentOctets += octets;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

export function buildEventIcs(event: ApiEvent, now: Date = new Date()): string | null {
  const period = getEventPeriod(event);
  if (!period) {
    return null;
  }
  const location = getEventCalendarLocation(event);
  const description = getEventCalendarDescription(event);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${ICS_PRODID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(event.uid)}`,
    `DTSTAMP:${formatUtcBasic(now)}`,
    `DTSTART:${formatUtcBasic(period.start)}`,
    `DTEND:${formatUtcBasic(period.end)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
    ...(description ? [`DESCRIPTION:${escapeIcsText(description)}`] : []),
    ...(event.event_url ? [`URL:${event.event_url}`] : []),
    ...(isVisibleEvent(event) ? [] : ['STATUS:CANCELLED']),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
