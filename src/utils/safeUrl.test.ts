import { describe, it, expect } from 'vitest';
import { isHttpUrl, toHttpUrlOrNull, sanitizeEventUrls, sanitizeGroupUrls } from './safeUrl';
import { makeEvent, makeGroupDetail } from '../test/fixtures';

describe('isHttpUrl', () => {
  it.each(['https://example.com/', 'http://example.com/path?q=1', 'HTTPS://EXAMPLE.COM/'])('accepts %s', (url) => {
    expect(isHttpUrl(url)).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    '//example.com/',
    '/relative/path',
    '',
    'not a url',
  ])('rejects %j', (url) => {
    expect(isHttpUrl(url)).toBe(false);
  });

  it('rejects non-string values', () => {
    expect(isHttpUrl(null)).toBe(false);
    expect(isHttpUrl(undefined)).toBe(false);
    expect(isHttpUrl(123)).toBe(false);
  });
});

describe('toHttpUrlOrNull', () => {
  it('returns http(s) URLs as is and null otherwise', () => {
    expect(toHttpUrlOrNull('https://example.com/')).toBe('https://example.com/');
    expect(toHttpUrlOrNull('javascript:alert(1)')).toBeNull();
  });
});

describe('sanitizeEventUrls', () => {
  it('keeps valid event and group URLs', () => {
    const event = makeEvent({ group_url: 'https://example.connpass.com/' });
    expect(sanitizeEventUrls(event)).toEqual(event);
  });

  it('replaces an unsafe event_url with an empty string', () => {
    const sanitized = sanitizeEventUrls(makeEvent({ event_url: 'javascript:alert(1)' }));
    expect(sanitized.event_url).toBe('');
  });

  it('replaces an unsafe group_url with null', () => {
    const sanitized = sanitizeEventUrls(makeEvent({ group_url: 'javascript:alert(1)' }));
    expect(sanitized.group_url).toBeNull();
  });

  it('does not add fields that the response did not include', () => {
    expect(sanitizeEventUrls({ uid: 'a' })).toEqual({ uid: 'a' });
  });

  it('does not mutate the input', () => {
    const event = makeEvent({ event_url: 'javascript:alert(1)' });
    sanitizeEventUrls(event);
    expect(event.event_url).toBe('javascript:alert(1)');
  });
});

describe('sanitizeGroupUrls', () => {
  it('nulls out unsafe link fields and keeps the rest', () => {
    const group = makeGroupDetail({
      url: 'javascript:alert(1)',
      website_url: 'https://example.com/',
      facebook_url: 'data:text/html,x',
      archive_url: 'vbscript:x',
    });
    expect(sanitizeGroupUrls(group)).toEqual({
      ...group,
      url: null,
      website_url: 'https://example.com/',
      facebook_url: null,
      archive_url: null,
    });
  });

  it('does not add fields that the response did not include', () => {
    expect(sanitizeGroupUrls({ key: 'g', title: 'G' })).toEqual({ key: 'g', title: 'G' });
  });
});
