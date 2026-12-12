import type { Context, MiddlewareHandler } from 'hono'
import type { Config } from '../../config/config'
import { HttpError } from '../../http/errors'
import { randomId } from '../../lib/ids'
import type { CfAccessVerifier } from './cf-access'
import type { TeacherDirectory } from './teacher-directory'
import type { TeacherRepository } from './teacher-repository'
import type { AppEnv, Teacher } from './types'

/**
 * Teacher identity from Cloudflare Access. Fails closed: no valid `Cf-Access-Jwt-Assertion` means
 * no teacher. The dev bypass needs env=development AND a configured email; config loading already
 * refuses that email anywhere else, and this guard checks again at request time.
 */

const NO_STORE = { 'Cache-Control': 'no-store' }

export type Resolution = { kind: 'ok'; teacher: Teacher } | { kind: 'denied' } | { kind: 'none' }

export interface TeacherAuth {
  /** `none`: no valid Access identity. `denied`: valid identity, not on the teacher list. */
  resolve(c: Context): Promise<Resolution>
  /** `/api/gv/*`: 401 + ApiError body. */
  requireApi: MiddlewareHandler<AppEnv>
  /** `/gv*` pages: 403 page. */
  requirePage: MiddlewareHandler<AppEnv>
}

export function createTeacherAuth(
  config: Config,
  verifier: CfAccessVerifier | null,
  teachers: TeacherRepository,
  directory: TeacherDirectory,
  now: () => number,
): TeacherAuth {
  const upsert = (email: string) =>
    teachers.upsertByEmail(email, randomId(), (email.split('@')[0] ?? email).slice(0, 60), now())

  async function resolve(c: Context): Promise<Resolution> {
    if (config.env === 'development' && config.devTeacherEmail) {
      return { kind: 'ok', teacher: upsert(config.devTeacherEmail.toLowerCase()) }
    }
    const token = c.req.header('cf-access-jwt-assertion')
    if (!verifier || !token) return { kind: 'none' }
    let email: string
    try {
      email = (await verifier.verify(token)).email
    } catch {
      return { kind: 'none' }
    }
    // Authenticated but not a teacher here: no row is created.
    if (!(await directory.isAllowed(email))) return { kind: 'denied' }
    return { kind: 'ok', teacher: upsert(email) }
  }

  return {
    resolve,
    requireApi: async (c, next) => {
      const r = await resolve(c)
      if (r.kind === 'none') throw new HttpError('unauthenticated', 'teacher sign-in required')
      if (r.kind === 'denied') throw new HttpError('forbidden', 'this account is not a teacher')
      c.set('teacher', r.teacher)
      await next()
    },
    requirePage: async (c, next) => {
      const r = await resolve(c)
      if (r.kind === 'denied') {
        return c.html(
          '<!doctype html><meta charset="utf-8"><title>403</title><h1>403</h1><p>Tài khoản này chưa được cấp quyền giáo viên.</p>',
          403,
          NO_STORE,
        )
      }
      if (r.kind === 'none') {
        return c.html(
          '<!doctype html><meta charset="utf-8"><title>403</title><h1>403</h1>',
          403,
          NO_STORE,
        )
      }
      c.set('teacher', r.teacher)
      await next()
    },
  }
}
