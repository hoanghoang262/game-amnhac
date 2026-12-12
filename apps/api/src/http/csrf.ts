import type { MiddlewareHandler } from 'hono'
import { HttpError } from './errors'

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF guard for state-changing requests: the Origin header must be present and same-origin (its
 * host equals the request Host, or it is the configured extra origin), and a body must be JSON.
 * A cross-site form cannot send JSON, and a cross-site fetch carries a foreign Origin.
 */
export function csrf(extraOrigin: string | null): MiddlewareHandler {
  return async (c, next) => {
    if (SAFE.has(c.req.method)) return next()
    const origin = c.req.header('origin')
    if (!origin) throw new HttpError('forbidden', 'missing Origin header')
    let originHost: string
    try {
      originHost = new URL(origin).host
    } catch {
      throw new HttpError('forbidden', 'bad Origin header')
    }
    const host = c.req.header('x-forwarded-host') ?? c.req.header('host')
    if (originHost !== host && origin !== extraOrigin) {
      throw new HttpError('forbidden', 'cross-origin request refused')
    }
    if (c.req.raw.body !== null) {
      const type = c.req.header('content-type') ?? ''
      if (!/^application\/json\s*(;|$)/i.test(type)) {
        throw new HttpError('invalid-request', 'content-type must be application/json')
      }
    }
    return next()
  }
}
