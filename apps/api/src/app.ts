import { apiError, HEALTH_PATH, type HealthResponse } from '@vonhac/contracts'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Config } from './config/config'
import type { SqlDb } from './db/sql'
import { createClientIp } from './http/client-ip'
import { csrf } from './http/csrf'
import { errorResponse, HttpError } from './http/errors'
import { notImplementedRoutes } from './http/not-implemented'
import { mountStatic } from './http/static'
import { ConnectionCap } from './lib/connection-cap'
import { RateLimiter } from './lib/rate-limit'
import { ClassroomRepository } from './modules/classroom/repository'
import { classroomRoutes } from './modules/classroom/routes'
import { ClassroomService } from './modules/classroom/service'
import { createCfAccessVerifier } from './modules/identity/cf-access'
import { identityRoutes, requireStudent } from './modules/identity/routes'
import { StudentService } from './modules/identity/student-service'
import { createTeacherAuth } from './modules/identity/teacher-auth'
import { staticTeacherDirectory } from './modules/identity/teacher-directory'
import { TeacherRepository } from './modules/identity/teacher-repository'
import type { AppEnv } from './modules/identity/types'
import { LiveHub } from './modules/live/hub'
import { LiveRepository } from './modules/live/repository'
import { liveRoutes } from './modules/live/routes'
import { LiveService } from './modules/live/service'

export interface AppDeps {
  config: Config
  db: SqlDb
  /** Unix milliseconds; tests inject a controllable clock. */
  now?: () => number
  /** Used to load the Cloudflare Access JWKS. */
  fetchImpl?: typeof fetch
  heartbeatMs?: number
  /** Tests pass their own hub to inspect subscribers. */
  hub?: LiveHub
}

/**
 * Everything is same-origin (one built bundle, EventSource/fetch to /api). Inline styles are needed
 * for React `style` attributes; images/fonts may be data: URIs, audio and workers may be blob:.
 * No inline or eval'd script.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const MAX_BODY_BYTES = 1024 * 1024

/**
 * Composition root: wires modules (identity, classroom, live) over one database. The HTTP surface
 * is pure routing; `main.ts` opens the real database and listens.
 */
export function createApp(deps: AppDeps): Hono<AppEnv> {
  const { config, db } = deps
  const now = deps.now ?? Date.now
  const limiter = new RateLimiter(now)
  const clientIp = createClientIp(config.trustedProxies)

  const classroomRepo = new ClassroomRepository(db)
  const live = new LiveService(
    new LiveRepository(db),
    classroomRepo,
    deps.hub ?? new LiveHub(),
    now,
  )
  const classroom = new ClassroomService(db, classroomRepo, now, {
    classDeleting: (id) => live.classDeleting(id),
  })
  const students = new StudentService(config.sessionSecret, classroomRepo, limiter, now)
  const verifier =
    config.cfTeamDomain && config.cfAud
      ? createCfAccessVerifier({
          teamDomain: config.cfTeamDomain,
          audience: config.cfAud,
          now,
          ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
        })
      : null
  const teacherAuth = createTeacherAuth(
    config,
    verifier,
    new TeacherRepository(db),
    staticTeacherDirectory(config.teacherEmails),
    now,
  )
  const student = requireStudent(students)

  const app = new Hono<AppEnv>()

  app.onError((e, c) => {
    if (e instanceof HttpError) return errorResponse(c, e)
    console.error('unhandled error', e)
    return errorResponse(c, new HttpError('internal', 'internal error'))
  })
  app.notFound((c) =>
    new URL(c.req.url).pathname.startsWith('/api/')
      ? c.json(apiError('not-found', 'no such route'), 404)
      : c.text('Not found', 404),
  )

  app.use('*', async (c, next) => {
    await next()
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'same-origin')
    c.header('X-Frame-Options', 'DENY')
    c.header('Content-Security-Policy', CSP)
    if (config.env === 'production') c.header('Strict-Transport-Security', 'max-age=31536000')
    if (new URL(c.req.url).pathname.startsWith('/api/') && !c.res.headers.has('Cache-Control')) {
      c.header('Cache-Control', 'no-store')
    }
  })

  // Teacher gate on the NORMALISED path (decoded, lower-cased, slashes collapsed), so encoded or
  // odd spellings such as /%67v, /GV or //api/gv cannot slip past routing: /gv* pages and /api/gv*.
  app.use('*', async (c, next) => {
    const path = normalisePath(new URL(c.req.url).pathname)
    if (path.startsWith('/gv')) return teacherAuth.requirePage(c, next)
    if (path.startsWith('/api/gv')) return teacherAuth.requireApi(c, next)
    await next()
  })

  app.use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => c.json(apiError('invalid-request', 'body too large'), 400),
    }),
  )
  app.use('/api/*', csrf(config.origin))

  app.get(HEALTH_PATH, (c) => {
    const body: HealthResponse = { status: 'ok', service: 'vonhac-api' }
    return c.json(body)
  })
  app.route('/', identityRoutes(students, config.env === 'production', student, clientIp))
  app.route('/', classroomRoutes(classroom))
  app.route(
    '/',
    liveRoutes({
      service: live,
      limiter,
      requireStudent: student,
      heartbeatMs: deps.heartbeatMs ?? 20_000,
      caps: new ConnectionCap(),
      clientIp,
    }),
  )
  app.route('/', notImplementedRoutes())

  if (config.webDir) mountStatic(app, config.webDir)
  return app
}

/** Lower-case, percent-decoded, duplicate slashes collapsed. An undecodable path counts as gated. */
export function normalisePath(raw: string): string {
  let p: string
  try {
    p = decodeURIComponent(raw)
  } catch {
    return '/gv'
  }
  return p.toLowerCase().replace(/\/{2,}/g, '/')
}
