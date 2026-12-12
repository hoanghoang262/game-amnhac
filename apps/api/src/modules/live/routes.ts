import {
  type LessonList,
  parseLessonInput,
  parseLiveCommand,
  parseStartLiveRequest,
  ROUTES,
  type StudentLiveResponse,
} from '@vonhac/contracts'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import { readBody } from '../../http/body'
import { HttpError, notFound } from '../../http/errors'
import type { ConnectionCap } from '../../lib/connection-cap'
import type { RateLimiter } from '../../lib/rate-limit'
import type { AppEnv } from '../identity/types'
import type { LiveService } from './service'
import { sseResponse } from './sse'

export interface LiveRouteDeps {
  service: LiveService
  limiter: RateLimiter
  requireStudent: MiddlewareHandler<AppEnv>
  heartbeatMs: number
  caps: ConnectionCap
  clientIp: (c: Context) => string
}

// A class may share one school address, so the per-address student cap is generous.
const MAX_TV_STREAMS_PER_IP = 10
const MAX_STUDENT_STREAMS_PER_IP = 80
const MAX_STREAMS_PER_STUDENT = 3

/** Lessons, teacher live control, the student live view and the two SSE streams. */
export function liveRoutes(d: LiveRouteDeps): Hono<AppEnv> {
  const r = new Hono<AppEnv>()
  const { service, clientIp } = d
  const G = ROUTES.gv

  /** All caps or none; the returned release frees every one (idempotent). */
  const acquire = (caps: [string, number][]): (() => void) => {
    const releases: (() => void)[] = []
    for (const [key, max] of caps) {
      const rel = d.caps.acquire(key, max)
      if (!rel) {
        for (const r of releases) r()
        throw new HttpError('rate-limited', 'too many open streams')
      }
      releases.push(rel)
    }
    return () => {
      for (const r of releases) r()
    }
  }

  r.get(G.lessons, (c) => {
    const body: LessonList = { lessons: service.listLessons(c.get('teacher').id) }
    return c.json(body)
  })
  r.post(G.lessons, async (c) => {
    const input = await readBody(c, parseLessonInput)
    return c.json(service.createLesson(c.get('teacher').id, input), 201)
  })
  r.get(G.lesson, (c) => c.json(service.getLesson(c.get('teacher').id, c.req.param('lessonId'))))
  r.put(G.lesson, async (c) => {
    const input = await readBody(c, parseLessonInput)
    return c.json(service.updateLesson(c.get('teacher').id, c.req.param('lessonId'), input))
  })
  r.delete(G.lesson, (c) => {
    service.deleteLesson(c.get('teacher').id, c.req.param('lessonId'))
    return c.body(null, 204)
  })

  r.post(G.startLive, async (c) => {
    const req = await readBody(c, parseStartLiveRequest)
    return c.json(service.start(c.get('teacher').id, c.req.param('lessonId'), req), 201)
  })
  r.get(G.live, (c) => c.json(service.get(c.get('teacher').id, c.req.param('liveId'))))
  r.post(G.liveCommand, async (c) => {
    const cmd = await readBody(c, parseLiveCommand)
    return c.json(service.command(c.get('teacher').id, c.req.param('liveId'), cmd))
  })

  r.get(ROUTES.hs.live, d.requireStudent, (c) => {
    const body: StudentLiveResponse = { live: service.studentView(c.get('student').classId) }
    return c.json(body)
  })

  r.get(ROUTES.live.tv, (c) => {
    if (!d.limiter.take(`tv:${clientIp(c)}`, 60, 60_000)) {
      throw new HttpError('rate-limited', 'too many connections')
    }
    const found = service.tvSnapshot(c.req.param('tvCode'))
    if (!found) throw notFound('lesson')
    const release = acquire([[`sse-tv:${clientIp(c)}`, MAX_TV_STREAMS_PER_IP]])
    return sseResponse({
      snapshot: found.view,
      subscribe: (l) => service.subscribe(found.id, l),
      heartbeatMs: d.heartbeatMs,
      signal: c.req.raw.signal,
      onClose: release,
    })
  })

  r.get(ROUTES.live.hs, d.requireStudent, (c) => {
    const found = service.studentSnapshot(c.get('student').classId)
    if (!found) throw notFound('running lesson')
    const release = acquire([
      [`sse-hs-ip:${clientIp(c)}`, MAX_STUDENT_STREAMS_PER_IP],
      [`sse-hs:${c.get('student').studentId}`, MAX_STREAMS_PER_STUDENT],
    ])
    return sseResponse({
      snapshot: found.view,
      subscribe: (l) => service.subscribe(found.id, l),
      heartbeatMs: d.heartbeatMs,
      signal: c.req.raw.signal,
      onClose: release,
    })
  })
  return r
}
