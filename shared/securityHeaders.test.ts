import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import {
  INDEX_INLINE_SCRIPT_HASHES,
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  isFrameablePath,
  withSecurityHeaders,
} from './securityHeaders';

function parseCsp(csp: string): Map<string, string[]> {
  return new Map(
    csp.split(';').map((directive) => {
      const [name, ...values] = directive.trim().split(/\s+/);
      return [name, values];
    }),
  );
}

describe('INDEX_INLINE_SCRIPT_HASHES', () => {
  it('matches every inline script in index.html (update the hash when the script changes)', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

    expect(inlineScripts.length).toBeGreaterThan(0);
    const hashes = inlineScripts.map((script) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`);
    expect(hashes).toEqual(INDEX_INLINE_SCRIPT_HASHES);
  });
});

describe('isFrameablePath', () => {
  it.each(['/widget/events', '/widget/calendar', '/widget/groups/abc/events', '/slides', '/slides/'])('allows framing %s', (path) => {
    expect(isFrameablePath(path)).toBe(true);
  });

  it.each(['/', '/widgets', '/events', '/groups/widget', '/slideshow', '/recap/2025'])('does not allow framing %s', (path) => {
    expect(isFrameablePath(path)).toBe(false);
  });
});

describe('buildContentSecurityPolicy', () => {
  it('allows the inline color-mode script by hash and never allows arbitrary inline scripts', () => {
    const scriptSrc = parseCsp(buildContentSecurityPolicy('/')).get('script-src');

    expect(scriptSrc).toEqual(expect.arrayContaining(INDEX_INLINE_SCRIPT_HASHES));
    expect(scriptSrc).toContain('https://static.cloudflareinsights.com');
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it('lets the app reach the event API, sync and push subscription backends', () => {
    const connectSrc = parseCsp(buildContentSecurityPolicy('/')).get('connect-src');

    expect(connectSrc).toEqual(expect.arrayContaining([
      'https://api.event.yamanashi.dev',
      'https://sync.event.yamanashi.dev',
      'https://notify.event.yamanashi.dev',
    ]));
    expect(connectSrc?.some((source) => source.includes('*'))).toBe(false);
  });

  it('blocks plugins and base-tag hijacking', () => {
    const csp = parseCsp(buildContentSecurityPolicy('/'));

    expect(csp.get('object-src')).toEqual(["'none'"]);
    expect(csp.get('base-uri')).toEqual(["'self'"]);
  });

  it('restricts framing to the same origin except for embeddable pages', () => {
    expect(parseCsp(buildContentSecurityPolicy('/groups/abc')).get('frame-ancestors')).toEqual(["'self'"]);
    expect(parseCsp(buildContentSecurityPolicy('/widget/events')).has('frame-ancestors')).toBe(false);
  });
});

describe('buildSecurityHeaders', () => {
  it('sends the basic headers on every response', () => {
    const headers = buildSecurityHeaders('/image-proxy', 'image/png');

    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Permissions-Policy']).toContain('camera=()');
  });

  it('sends the CSP in report-only mode, and only for HTML', () => {
    expect(buildSecurityHeaders('/', 'text/html; charset=utf-8')['Content-Security-Policy-Report-Only']).toBeDefined();
    expect(buildSecurityHeaders('/', 'text/html; charset=utf-8')['Content-Security-Policy']).toBeUndefined();
    expect(buildSecurityHeaders('/sitemap.xml', 'application/xml')['Content-Security-Policy-Report-Only']).toBeUndefined();
  });

  it('denies framing by other sites except on embeddable pages', () => {
    expect(buildSecurityHeaders('/', 'text/html')['X-Frame-Options']).toBe('SAMEORIGIN');
    expect(buildSecurityHeaders('/widget/events', 'text/html')['X-Frame-Options']).toBeUndefined();
    expect(buildSecurityHeaders('/slides', 'text/html')['X-Frame-Options']).toBeUndefined();
  });
});

describe('withSecurityHeaders', () => {
  it('adds the headers while keeping status, body and existing headers', async () => {
    const original = new Response('<p>hi</p>', {
      status: 404,
      statusText: 'Not Found',
      headers: { 'content-type': 'text/html', 'cache-control': 'public, max-age=120' },
    });

    const response = withSecurityHeaders(original, '/');

    expect(response.status).toBe(404);
    expect(response.statusText).toBe('Not Found');
    expect(await response.text()).toBe('<p>hi</p>');
    expect(response.headers.get('cache-control')).toBe('public, max-age=120');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy-report-only')).toContain("default-src 'self'");
  });

  it('does not overwrite a header the response already has', () => {
    const original = new Response(null, { headers: { 'Referrer-Policy': 'no-referrer' } });

    expect(withSecurityHeaders(original, '/').headers.get('referrer-policy')).toBe('no-referrer');
  });

  it('works on responses whose headers are immutable (e.g. from fetch)', () => {
    const original = Response.redirect('https://hub.yamanashi.dev/events/', 301);

    const response = withSecurityHeaders(original, '/events');

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://hub.yamanashi.dev/events/');
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  });
});
