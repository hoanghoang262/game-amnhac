import { describe, expect, it } from 'vitest'
import { cookieOf, type Harness, makeHarness } from '../../testing/harness'

const json = async <T>(r: Response) => (await r.json()) as T

const STEPS = [
  { id: 's1', type: 'chao-lop', title: 'Chào lớp', note: 'BÍ-MẬT-CỦA-CÔ' },
  { id: 's2', type: 'thi-dua', title: 'Thi đua', note: 'ghi chú 2' },
]

async function setup(h: Harness) {
  const t = await h.teacher()
  const cls = await json<{ id: string; joinCode: string }>(
    await h.call('POST', '/api/gv/classes', { body: { name: '2A3', grade: 2 }, headers: t }),
  )
  const roster = await json<{ created: { id: string }[] }>(
    await h.call('POST', `/api/gv/classes/${cls.id}/roster`, {
      body: { names: ['An'] },
      headers: t,
    }),
  )
  const lesson = await json<{ id: string }>(
    await h.call('POST', '/api/gv/lessons', { body: { title: 'Bài 1', steps: STEPS }, headers: t }),
  )
  const live = await json<{ id: string; tvCode: string }>(
    await h.call('POST', `/api/gv/lessons/${lesson.id}/live`, {
      body: { classId: cls.id },
      headers: t,
    }),
  )
  const pick = await h.call('POST', '/api/hs/pick', {
    body: { code: cls.joinCode, studentId: roster.created[0]?.id },
  })
  return { t, cls, lesson, live, studentCookie: cookieOf(pick) as string }
}

/** Reads SSE messages incrementally. */
function reader(res: Response) {
  const r = (res.body as ReadableStream<Uint8Array>).getReader()
  const dec = new TextDecoder()
  let buf = ''
  return {
    /** Next message. Heartbeat comments (every 50 ms in tests) are skipped unless `comments` is set. */
    async next(
      comments = false,
    ): Promise<{ data?: Record<string, unknown>; comment?: string } | null> {
      for (;;) {
        const i = buf.indexOf('\n\n')
        if (i >= 0) {
          const msg = buf.slice(0, i)
          buf = buf.slice(i + 2)
          if (msg.startsWith(':')) {
            if (comments) return { comment: msg }
            continue
          }
          return { data: JSON.parse(msg.replace(/^data: /, '')) }
        }
        const { value, done } = await r.read()
        if (done) return null
        buf += dec.decode(value, { stream: true })
      }
    },
    cancel: () => r.cancel(),
  }
}

describe('lessons', () => {
  it('stores lessons per teacher (CRUD, isolation)', async () => {
    const h = await makeHarness()
    const a = await h.teacher('a@example.com')
    const b = await h.teacher('b@example.com')
    const l = await json<{ id: string; title: string }>(
      await h.call('POST', '/api/gv/lessons', { body: { title: 'L', steps: STEPS }, headers: a }),
    )
    expect((await h.call('GET', `/api/gv/lessons/${l.id}`, { headers: b })).status).toBe(404)
    const put = await h.call('PUT', `/api/gv/lessons/${l.id}`, {
      body: { title: 'L2', steps: STEPS },
      headers: a,
    })
    expect((await json<{ title: string }>(put)).title).toBe('L2')
    expect(
      (await json<{ lessons: unknown[] }>(await h.call('GET', '/api/gv/lessons', { headers: b })))
        .lessons,
    ).toEqual([])
    expect((await h.call('DELETE', `/api/gv/lessons/${l.id}`, { headers: a })).status).toBe(204)
  })
})

describe('live control', () => {
  it('applies commands with the contract reducer and returns the teacher view', async () => {
    const h = await makeHarness()
    const { t, live } = await setup(h)
    const cmd = (body: unknown) =>
      h.call('POST', `/api/gv/live/${live.id}/command`, { body, headers: t })
    expect((await json<{ stepIndex: number }>(await cmd({ type: 'next' }))).stepIndex).toBe(1)
    expect((await json<{ stepIndex: number }>(await cmd({ type: 'next' }))).stepIndex).toBe(1) // clamped
    const scored = await json<{ teamScores: Record<string, number>; locked: boolean }>(
      await cmd({ type: 'score', team: 'mua-lan', delta: 1 }),
    )
    expect(scored.teamScores['mua-lan']).toBe(1)
    expect((await json<{ locked: boolean }>(await cmd({ type: 'lock' }))).locked).toBe(true)
    expect((await cmd({ type: 'bogus' })).status).toBe(400)
    const full = await json<{ steps: { note?: string }[] }>(
      await h.call('GET', `/api/gv/live/${live.id}`, { headers: t }),
    )
    expect(full.steps[0]?.note).toBe('BÍ-MẬT-CỦA-CÔ') // the teacher keeps notes
    expect(await json(await cmd({ type: 'end' }))).toMatchObject({ ended: true })
    expect((await cmd({ type: 'next' })).status).toBe(409)
  })
  it("refuses another teacher's session and class", async () => {
    const h = await makeHarness()
    const { live, lesson, cls } = await setup(h)
    const mallory = await h.teacher('mallory@example.com')
    expect((await h.call('GET', `/api/gv/live/${live.id}`, { headers: mallory })).status).toBe(404)
    expect(
      (
        await h.call('POST', `/api/gv/live/${live.id}/command`, {
          body: { type: 'lock' },
          headers: mallory,
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await h.call('POST', `/api/gv/lessons/${lesson.id}/live`, {
          body: { classId: cls.id },
          headers: mallory,
        })
      ).status,
    ).toBe(404)
  })
  it('gives students a small view and null when nothing runs', async () => {
    const h = await makeHarness()
    const { t, live, studentCookie, cls } = await setup(h)
    expect(await json(await h.call('GET', '/api/hs/live', { cookie: studentCookie }))).toEqual({
      live: { sessionId: live.id, locked: false, ended: false },
    })
    await h.call('POST', `/api/gv/live/${live.id}/command`, { body: { type: 'end' }, headers: t })
    expect(await json(await h.call('GET', '/api/hs/live', { cookie: studentCookie }))).toEqual({
      live: null,
    })
    expect(cls.id).toBeTruthy()
    expect((await h.call('GET', '/api/hs/live')).status).toBe(401)
  })
})

describe('SSE', () => {
  it('TV stream: first event is the public state without notes or private ids, then deltas', async () => {
    const h = await makeHarness()
    const { t, live } = await setup(h)
    const res = await h.call('GET', `/api/live/tv/${live.tvCode.toLowerCase()}/events`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    const sse = reader(res)

    const first = await sse.next()
    expect(first?.data).toMatchObject({ seq: 1, type: 'state' })
    const raw = JSON.stringify(first?.data)
    expect(raw).not.toContain('BÍ-MẬT-CỦA-CÔ')
    expect(raw).not.toContain('"note"')
    const session = ((first as { data: unknown }).data as { session: Record<string, unknown> })
      .session
    expect(session).not.toHaveProperty('lessonId')
    expect(session).not.toHaveProperty('classId')
    expect(session.tvCode).toBe(live.tvCode)

    await h.call('POST', `/api/gv/live/${live.id}/command`, { body: { type: 'next' }, headers: t })
    await h.call('POST', `/api/gv/live/${live.id}/command`, {
      body: { type: 'score', team: 'trong-hoi', delta: 1 },
      headers: t,
    })
    expect((await sse.next())?.data).toEqual({ seq: 2, type: 'step', stepIndex: 1 })
    expect((await sse.next())?.data).toEqual({ seq: 3, type: 'score', team: 'trong-hoi', score: 1 })

    await h.call('POST', `/api/gv/live/${live.id}/command`, { body: { type: 'end' }, headers: t })
    expect((await sse.next())?.data).toEqual({ seq: 4, type: 'ended' })
    expect(await sse.next()).toBeNull() // stream closed after the end
  })
  it('sends heartbeat comments and cleans up when the client disconnects', async () => {
    const h = await makeHarness()
    const { live } = await setup(h)
    const res = await h.call('GET', `/api/live/tv/${live.tvCode}/events`)
    const sse = reader(res)
    await sse.next() // state
    expect((await sse.next(true))?.comment).toBe(': ping')
    expect(h.hub.count(live.id)).toBe(1)
    await sse.cancel()
    expect(h.hub.count(live.id)).toBe(0)
    const again = reader(await h.call('GET', `/api/live/tv/${live.tvCode}/events`))
    expect((await again.next())?.data).toMatchObject({ seq: 1, type: 'state' })
    await again.cancel()
  })
  it('student stream needs the cookie and carries the same public state', async () => {
    const h = await makeHarness()
    const { live, studentCookie } = await setup(h)
    expect((await h.call('GET', '/api/live/hs/events')).status).toBe(401)
    const sse = reader(await h.call('GET', '/api/live/hs/events', { cookie: studentCookie }))
    const first = await sse.next()
    expect(first?.data).toMatchObject({ seq: 1, type: 'state' })
    expect(JSON.stringify(first?.data)).not.toContain('"note"')
    expect(((first as { data: unknown }).data as { session: { id: string } }).session.id).toBe(
      live.id,
    )
    await sse.cancel()
  })
  it('404s an unknown TV code', async () => {
    const h = await makeHarness()
    expect((await h.call('GET', '/api/live/tv/ZZZZZZ/events')).status).toBe(404)
  })
  it('a new session for the class ends the previous stream', async () => {
    const h = await makeHarness()
    const { t, live, lesson, cls } = await setup(h)
    const sse = reader(await h.call('GET', `/api/live/tv/${live.tvCode}/events`))
    await sse.next()
    await h.call('POST', `/api/gv/lessons/${lesson.id}/live`, {
      body: { classId: cls.id },
      headers: t,
    })
    expect((await sse.next())?.data).toMatchObject({ type: 'ended' })
  })
})

describe('modules not built yet', () => {
  it('answer 501 (after the auth check)', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    for (const [m, p] of [
      ['GET', '/api/gv/assignments'],
      ['GET', '/api/gv/songs'],
      ['GET', '/api/hs/assignments'],
      ['POST', '/api/doodle'],
    ] as const) {
      const r = await h.call(m, p, { headers: t })
      expect(r.status, p).toBe(501)
    }
    expect((await h.call('GET', '/api/gv/songs')).status).toBe(401)
  })
})
