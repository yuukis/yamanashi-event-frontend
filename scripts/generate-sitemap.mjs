import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { siteConfig } from '../site.config.ts';

const SITE_URL = siteConfig.site.url;
const START_YEAR = siteConfig.site.firstEventYear;
const GROUPS_API_URL = `${siteConfig.apiOrigin}/groups?fields=key`;

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, '../public/sitemap.xml');

async function fetchGroupKeys() {
  try {
    const res = await fetch(GROUPS_API_URL, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const groups = await res.json();
    return groups.map((group) => group.key).filter(Boolean);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`sitemap.xml: groups API unavailable, group URLs omitted (${message})`);
    return [];
  }
}

const currentYear = new Date().getFullYear();
const paths = ['/', '/guide', '/reports', '/widgets', '/events', '/groups'];
for (let year = START_YEAR; year <= currentYear; year++) {
  paths.push(`/events/${year}`);
}
for (const key of await fetchGroupKeys()) {
  paths.push(`/groups/${encodeURIComponent(key)}`);
}

const urlEntries = paths
  .map((path) => `  <url>\n    <loc>${SITE_URL}${path}</loc>\n  </url>`)
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>\n`;

writeFileSync(outPath, xml);
console.log(`sitemap.xml generated: ${paths.length} URLs`);
