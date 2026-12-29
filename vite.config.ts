import { defineConfig } from 'vitest/config'
import type { Connect, Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { IMAGE_PROXY_PATH, buildImageProxyResponseHeaders, resolveImageProxyTarget } from './shared/imageProxy'
import { fillSiteHtml } from './shared/siteHtml'

// 本番では Pages Function(functions/image-proxy.ts)が返す /image-proxy を、
// 開発サーバーと vite preview でも同じ決まり(shared/imageProxy.ts)で返す。
// これが無いと、ロゴの外周の色を読み取れず枠がすべて白になる。
function imageProxyForDev(): Plugin {
  const handle: Connect.NextHandleFunction = async (req, res) => {
    const target = resolveImageProxyTarget(new URL(req.originalUrl ?? req.url ?? '', 'http://localhost').toString())
    // tsconfig.node.json は strict でないため、ok では型が絞れない
    if ('status' in target) {
      res.statusCode = target.status
      res.end(target.status === 400 ? 'Bad Request' : 'Forbidden')
      return
    }
    try {
      // 許可した置き場所からほかの場所へ転送されないよう、リダイレクトはたどらずに断る
      const upstream = await fetch(target.url, { redirect: 'manual' })
      const contentType = upstream.headers.get('content-type') ?? ''
      if (!upstream.ok || !contentType.startsWith('image/')) {
        res.statusCode = 502
        res.end('Bad Gateway')
        return
      }
      for (const [name, value] of Object.entries(buildImageProxyResponseHeaders(contentType))) {
        res.setHeader(name, value)
      }
      res.end(Buffer.from(await upstream.arrayBuffer()))
    } catch {
      res.statusCode = 502
      res.end('Bad Gateway')
    }
  }
  return {
    name: 'image-proxy-for-dev',
    configureServer(server) {
      server.middlewares.use(IMAGE_PROXY_PATH, handle)
    },
    configurePreviewServer(server) {
      server.middlewares.use(IMAGE_PROXY_PATH, handle)
    },
  }
}

function siteHtml(): Plugin {
  return {
    name: 'site-html',
    transformIndexHtml: { order: 'pre', handler: (html) => fillSiteHtml(html) },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), siteHtml(), imageProxyForDev()],
  // Keep the browser target used by Vite 5 when upgrading the build tool.
  build: {
    target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
})
