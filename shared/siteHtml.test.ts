import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { siteConfig } from '../site.config';
import { fillSiteHtml } from './siteHtml';

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');

describe('fillSiteHtml', () => {
  it('fills every placeholder in index.html', () => {
    const filled = fillSiteHtml(html);

    expect(filled).not.toMatch(/%[A-Z_…]+%/);
    expect(filled).toContain(`<title>${siteConfig.site.name}</title>`);
  });

  it('leaves out the feed link and the analytics script when they are not used', () => {
    const filled = fillSiteHtml(html, {
      ...siteConfig,
      features: { ...siteConfig.features, feedOrigin: null, analyticsToken: null },
    });

    expect(filled).not.toContain('application/rss+xml');
    expect(filled).not.toContain('cloudflareinsights');
  });

  it('escapes the values', () => {
    const filled = fillSiteHtml(html, { ...siteConfig, site: { ...siteConfig.site, name: 'A & "B" <C>' } });

    expect(filled).toContain('<title>A &amp; &quot;B&quot; &lt;C&gt;</title>');
  });
});
