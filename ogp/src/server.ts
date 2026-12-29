import { createServer } from 'node:http';
import { siteConfig } from '../../site.config';
import { normalizeEventOgpVersion } from '../../shared/eventOgp';
import { createRenderQueue } from './common';
import { createGroupRenderer } from './groupRender';
import { createGroupOgpService } from './groupService';
import { createRenderer } from './render';
import { createOgpService } from './service';

const {
  PORT = '8002',
  HOST = '127.0.0.1',
  API_ORIGIN = siteConfig.apiOrigin,
  FONTS_DIR = 'fonts',
  CACHE_DIR = 'cache',
} = process.env;

const PATH_PATTERN = /^\/ogp\/(event|group)\/([^/]+)$/;
const FINAL_CACHE_CONTROL = 'public, max-age=86400';
// 画像やロゴが取れなかったときや、頼まれた版と違うものを返すときは、すぐに取り直せるようにする
const TEMPORARY_CACHE_CONTROL = 'public, max-age=300';

// 描くのはイベントとコミュニティを合わせて1枚ずつ
const queue = createRenderQueue();
const services = {
  event: createOgpService({ apiOrigin: API_ORIGIN, cacheDir: CACHE_DIR, render: createRenderer(FONTS_DIR), queue }),
  group: createGroupOgpService({ apiOrigin: API_ORIGIN, cacheDir: CACHE_DIR, render: createGroupRenderer(FONTS_DIR), queue }),
};

const server = createServer(async (req, res) => {
  const [path, query] = (req.url ?? '').split('?');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  if (path === '/healthz') {
    res.writeHead(200).end('ok');
    return;
  }
  const [, kind, file] = PATH_PATTERN.exec(path) ?? [];
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  try {
    const result = await services[kind as keyof typeof services](file, normalizeEventOgpVersion(new URLSearchParams(query).get('v')));
    if (result.status !== 200) {
      res.writeHead(result.status, { 'Cache-Control': 'no-store' }).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Content-Length': result.body.length,
      'Cache-Control': result.isFinal ? FINAL_CACHE_CONTROL : TEMPORARY_CACHE_CONTROL,
      'X-Content-Type-Options': 'nosniff',
    }).end(req.method === 'HEAD' ? undefined : result.body);
  } catch (err) {
    console.error(`failed to create ${kind}/${file}`, err);
    res.writeHead(500, { 'Cache-Control': 'no-store' }).end();
  }
});

server.listen(Number(PORT), HOST, () => console.log(`listening on ${HOST}:${PORT}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
