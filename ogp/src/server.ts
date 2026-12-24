import { createServer } from 'node:http';
import { createRenderer } from './render';
import { createOgpService } from './service';

const {
  PORT = '8002',
  HOST = '127.0.0.1',
  API_ORIGIN = 'https://api.event.yamanashi.dev',
  FONTS_DIR = 'fonts',
  CACHE_DIR = 'cache',
} = process.env;

const PATH_PATTERN = /^\/ogp\/event\/([^/]+)$/;
// 画像やロゴが取れなかったときは、少しあとに作り直せるようにする
const COMPLETE_CACHE_CONTROL = 'public, max-age=86400';
const INCOMPLETE_CACHE_CONTROL = 'public, max-age=300';

const getOgpImage = createOgpService({
  apiOrigin: API_ORIGIN,
  cacheDir: CACHE_DIR,
  render: createRenderer(FONTS_DIR),
});

const server = createServer(async (req, res) => {
  const path = (req.url ?? '').split('?')[0];
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  if (path === '/healthz') {
    res.writeHead(200).end('ok');
    return;
  }
  const file = PATH_PATTERN.exec(path)?.[1];
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  try {
    const result = await getOgpImage(file);
    if (result.status !== 200) {
      res.writeHead(result.status, { 'Cache-Control': 'no-store' }).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Content-Length': result.body.length,
      'Cache-Control': result.isComplete ? COMPLETE_CACHE_CONTROL : INCOMPLETE_CACHE_CONTROL,
      'X-Content-Type-Options': 'nosniff',
    }).end(req.method === 'HEAD' ? undefined : result.body);
  } catch (err) {
    console.error(`failed to create ${file}`, err);
    res.writeHead(500, { 'Cache-Control': 'no-store' }).end();
  }
});

server.listen(Number(PORT), HOST, () => console.log(`listening on ${HOST}:${PORT}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
