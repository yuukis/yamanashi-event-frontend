import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { siteConfig } from '../site.config.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distIndexPath = join(__dirname, '../dist/index.html');
const outDir = join(__dirname, '../dist/events');
const outPath = join(outDir, 'index.html');

const { site, region } = siteConfig;
const escapeHtml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const title = escapeHtml(`イベントアーカイブ - ${site.name}`);
const description = escapeHtml(`${site.firstEventYear}年から現在まで、${region.prefecture}内で開催されたIT勉強会の記録を振り返れるイベントアーカイブです。`);

const ogTag = (property) => new RegExp(`<meta property="${property}" content="[^"]*" />`);
const replacements = [
  [/<title>[^<]*<\/title>/, `<title>${title}</title>`],
  [ogTag('og:title'), `<meta property="og:title" content="${title}" />`],
  [ogTag('og:description'), `<meta property="og:description" content="${description}" />`],
  [ogTag('og:url'), `<meta property="og:url" content="${site.url}/events" />`],
  [ogTag('og:image'), `<meta property="og:image" content="${site.url}/ogp-events.png" />`],
];

let html = readFileSync(distIndexPath, 'utf-8');

for (const [from, to] of replacements) {
  if (!from.test(html)) {
    throw new Error(`generate-events-ogp: expected tag not found in dist/index.html: ${from}`);
  }
  html = html.replace(from, () => to);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(outPath, html);
console.log('dist/events/index.html generated with /events-specific OGP tags');
