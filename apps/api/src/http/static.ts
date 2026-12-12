import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import type { Context, Env, Hono } from 'hono'

/** Serves the built web platform with SPA fallback. Gating of /gv* happens before this runs. */

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
}

async function readIfFile(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path)
  } catch {
    return null
  }
}

export function mountStatic<E extends Env>(app: Hono<E>, webDir: string): void {
  const root = resolve(webDir)
  const handler = async (c: Context): Promise<Response> => {
    let pathname: string
    try {
      pathname = decodeURIComponent(new URL(c.req.url).pathname)
    } catch {
      return c.text('Bad request', 400)
    }
    if (pathname.startsWith('/api/')) return c.notFound()

    const target = normalize(join(root, pathname))
    const inside = target === root || target.startsWith(root + sep)
    const ext = extname(pathname)
    if (ext) {
      if (!inside) return c.text('Not found', 404)
      const body = await readIfFile(target)
      if (body) {
        // Vite fingerprints everything under /assets/, so it can be cached for good.
        const cache = pathname.startsWith('/assets/')
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600'
        return c.body(new Uint8Array(body), 200, {
          'Content-Type': TYPES[ext.toLowerCase()] ?? 'application/octet-stream',
          'Cache-Control': cache,
        })
      }
      return c.text('Not found', 404)
    }
    // SPA route: the shell decides what to render. Never cached so deploys take effect at once.
    const index = await readIfFile(join(root, 'index.html'))
    if (!index) return c.text('Not found', 404)
    return c.body(new Uint8Array(index), 200, {
      'Content-Type': TYPES['.html'] as string,
      'Cache-Control': 'no-cache',
    })
  }
  app.get('*', handler)
  app.on('HEAD', '*', handler)
}
