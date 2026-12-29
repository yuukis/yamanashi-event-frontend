// site.config.ts から public/manifest.json と public/robots.txt を作る(npm run dev/build の前に動く)。
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { siteConfig } from '../site.config.ts';

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '../public');
const { site } = siteConfig;

const manifest = {
  short_name: site.shortName,
  name: site.name,
  icons: [
    { src: 'favicon.ico', sizes: '16x16', type: 'image/x-icon' },
    { src: 'icon-192.png', type: 'image/png', sizes: '192x192' },
    { src: 'icon-512.png', type: 'image/png', sizes: '512x512' },
  ],
  start_url: '/',
  scope: '/',
  display: 'standalone',
  theme_color: '#394255',
  background_color: '#ffffff',
};

const robots = `User-agent: *
Allow: /
Disallow: /widget/

Sitemap: ${site.url}/sitemap.xml
`;

writeFileSync(join(publicDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(join(publicDir, 'robots.txt'), robots);
console.log('manifest.json and robots.txt generated');
