import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

/**
 * Platform build: the classroom tool as a multi-file site (base `/`, history fallback), served by
 * apps/api at vonhac.hoangnh.online. Same app as the offline single file (`vite.config.ts`).
 *   dev:    vite --config vite.platform.config.ts
 *   build:  vite build --config vite.platform.config.ts          -> dist-platform
 * The parked student / teacher / TV shells build with vite.parked.config.ts.
 */
function platformHtml(): Plugin {
  return {
    name: 'vonhac-platform-html',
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
          req.url = `/platform.html${url.includes('?') ? url.slice(url.indexOf('?')) : ''}`
        }
        next()
      })
    },
    // The built page is served as index.html (preview and static hosts fall back to it).
    generateBundle(_o, bundle) {
      const page = bundle['platform.html']
      if (page && page.type === 'asset') {
        delete bundle['platform.html']
        this.emitFile({ type: 'asset', fileName: 'index.html', source: page.source })
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), platformHtml()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { __VONHAC_API__: JSON.stringify(mode === 'mock' ? 'mock' : 'http') },
  build: {
    target: 'es2020',
    outDir: 'dist-platform',
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./platform.html', import.meta.url)) },
  },
}))
