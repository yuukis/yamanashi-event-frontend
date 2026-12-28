import { siteConfig } from '../site.config';
import type { SiteConfig } from './siteConfigType';

// index.html の %…% を site.config.ts の値に置き換える(vite.config.ts から使う)。

const PLACEHOLDER_NOTE_PATTERN = /<!-- %…%[^>]*-->\n/;

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function buildFeedLink(name: string, feedOrigin: string): string {
  return `    <link rel="alternate" type="application/rss+xml"
          title="${escapeHtml(name)} - 新着・更新イベント"
          href="${escapeHtml(feedOrigin)}/feed.xml" />
`;
}

function buildAnalytics(token: string): string {
  return `    <!-- Cloudflare Web Analytics -->
    <script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "${escapeHtml(token)}"}'></script>
    <!-- End Cloudflare Web Analytics -->
`;
}

export function fillSiteHtml(html: string, { site, region, features }: SiteConfig = siteConfig): string {
  const values: Record<string, string> = {
    SITE_NAME: escapeHtml(site.name),
    SITE_SHORT_NAME: escapeHtml(site.shortName),
    SITE_URL: escapeHtml(site.url),
    PREFECTURE_NAME: escapeHtml(region.prefecture),
    FEED_LINK: features.feedOrigin ? buildFeedLink(site.name, features.feedOrigin) : '',
    ANALYTICS: features.analyticsToken ? buildAnalytics(features.analyticsToken) : '',
  };
  return html
    .replace(PLACEHOLDER_NOTE_PATTERN, '')
    .replace(/%([A-Z_]+)%/g, (placeholder, key: string) => values[key] ?? placeholder);
}
