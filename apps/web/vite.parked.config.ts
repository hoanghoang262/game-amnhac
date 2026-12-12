import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

/**
 * PARKED build: the student, teacher and TV shells (kept, not mounted in production; see
 * docs/design/classroom-tool.md). Multi-file, base `/`, history routing. The API adapter is chosen
 * at build time: mode `mock` = in-memory (dev, e2e), anything else = HTTP on the same origin.
 *   dev (mock):          vite --config vite.parked.config.ts --mode mock
 *   build (mock, e2e):   vite build --config vite.parked.config.ts --mode mock   -> dist-parked-mock
 */
function parkedHtml(): Plugin {
  return {
    name: 'vonhac-parked-html',
    enforce: 'post',
    // History routing in dev: every extension-less page request gets the platform page, not index.html.
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? ''
        const path = url.split('?')[0] ?? ''
        const wantsHtml = (req.headers.accept ?? '').includes('text/html')
        if (
          req.method === 'GET' &&
          wantsHtml &&
          !/\.[a-z0-9]+$/i.test(path) &&
          !path.startsWith('/@')
        ) {
          req.url = `/parked.html${url.includes('?') ? url.slice(url.indexOf('?')) : ''}`
        }
        next()
      })
    },
    // The built page is served as index.html (preview and static hosts fall back to it).
    generateBundle(_o, bundle) {
      const page = bundle['parked.html']
      if (page && page.type === 'asset') {
        delete bundle['parked.html']
        this.emitFile({ type: 'asset', fileName: 'index.html', source: page.source })
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), parkedHtml()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { __VONHAC_API__: JSON.stringify(mode === 'mock' ? 'mock' : 'http') },
  build: {
    target: 'es2020',
    outDir: 'dist-parked-mock',
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./parked.html', import.meta.url)) },
  },
}))
