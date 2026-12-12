import {
  type LogoutResponse,
  parseJoinClassRequest,
  parsePickStudentRequest,
  ROUTES,
  type TeacherMe,
} from '@vonhac/contracts'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { readBody } from '../../http/body'
import { HttpError } from '../../http/errors'
import { SESSION_TTL_SECONDS, type StudentService } from './student-service'
import { type AppEnv, STUDENT_COOKIE } from './types'

/** `requireStudent`: 401 unless the signed cookie is valid and its student still exists. */
export function requireStudent(service: StudentService): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const session = await service.fromCookie(getCookie(c, STUDENT_COOKIE))
    if (!session) throw new HttpError('unauthenticated', 'student session required')
    c.set('student', session)
    await next()
  }
}

export function identityRoutes(
  service: StudentService,
  secureCookie: boolean,
  student: MiddlewareHandler<AppEnv>,
  clientIp: (c: Context) => string,
): Hono<AppEnv> {
  const r = new Hono<AppEnv>()
  const cookieOpts = {
    httpOnly: true,
    sameSite: 'Lax',
    secure: secureCookie,
    path: '/',
  } as const

  r.get(ROUTES.gv.me, (c) => {
    const t = c.get('teacher')
    const body: TeacherMe = { email: t.email, displayName: t.displayName, school: t.school }
    return c.json(body)
  })

  r.post(ROUTES.hs.join, async (c) => {
    const req = await readBody(c, parseJoinClassRequest)
    return c.json(service.join(req, clientIp(c)))
  })
  r.post(ROUTES.hs.pick, async (c) => {
    const req = await readBody(c, parsePickStudentRequest)
    const { session, cookie } = await service.pick(req, clientIp(c))
    setCookie(c, STUDENT_COOKIE, cookie, { ...cookieOpts, maxAge: SESSION_TTL_SECONDS })
    return c.json({ session })
  })
  r.get(ROUTES.hs.me, student, (c) => c.json(c.get('student')))
  r.post(ROUTES.hs.logout, (c) => {
    deleteCookie(c, STUDENT_COOKIE, cookieOpts)
    const body: LogoutResponse = { ok: true }
    return c.json(body)
  })
  return r
}
