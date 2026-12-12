import { ApiCallError, type LiveEvent } from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import { isNetworkError } from './errors'
import { createHttpApi, httpStatus, SESSION_EXPIRED_EVENT } from './http'
import { createMockApi } from './mock'

interface Call {
  url: string
  init: RequestInit
}

function fakeFetch(reply: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = []
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return reply(url, init)
  }) as unknown as typeof fetch
  return { f, calls }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('http adapter', () => {
  it('sends credentials, builds the URL and validates the body', async () => {
    const mock = createMockApi()
    const classes = await mock.gvListClasses()
    const { f, calls } = fakeFetch(() => json(classes))
    const api = createHttpApi('https://x.test/', { fetch: f })
    const res = await api.gvListClasses()
    expect(res.classes).toHaveLength(3)
    expect(calls[0]?.url).toBe('https://x.test/api/gv/classes')
    expect(calls[0]?.init.credentials).toBe('include')
    expect(calls[0]?.init.method).toBe('GET')
  })

  it('encodes ids and sends JSON bodies', async () => {
    const { f, calls } = fakeFetch(() => json({ pictureCode: ['meo', 'ca', 'ong', 'oc'] }))
    const api = createHttpApi('', { fetch: f })
    await api.gvIssuePictureCode('a b', 'hs/1')
    expect(calls[0]?.url).toBe('/api/gv/classes/a%20b/students/hs%2F1/picture-code')
    expect(calls[0]?.init.method).toBe('POST')
    const g = fakeFetch(() => json({ assignments: [] }))
    await createHttpApi('', { fetch: g.f }).gvListAssignments('c 1')
    expect(g.calls[0]?.url).toBe('/api/gv/assignments?classId=c%201')
    const h = fakeFetch(() => new Response(null, { status: 204 }))
    await createHttpApi('', { fetch: h.f }).gvDeleteClass('c1')
    expect(h.calls[0]?.init.method).toBe('DELETE')
  })

  it('turns an ApiError body into ApiCallError with its code', async () => {
    const { f } = fakeFetch(() =>
      json({ error: { code: 'class-code-unknown', message: 'nope' } }, 404),
    )
    const api = createHttpApi('', { fetch: f })
    await expect(api.hsJoin({ code: 'ABC-1234' })).rejects.toMatchObject({
      name: 'ApiCallError',
      code: 'class-code-unknown',
    })
  })

  it('maps non-contract failures: bad status body, bad success body, network down', async () => {
    const a = createHttpApi('', { fetch: fakeFetch(() => new Response('oops', { status: 502 })).f })
    await expect(a.gvMe()).rejects.toMatchObject({ code: 'internal' })
    const b = createHttpApi('', { fetch: fakeFetch(() => new Response('', { status: 401 })).f })
    await expect(b.gvMe()).rejects.toMatchObject({ code: 'unauthenticated' })
    const c = createHttpApi('', { fetch: fakeFetch(() => json({ email: 3 })).f })
    const err = await c.gvMe().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiCallError)
    expect((err as ApiCallError).message).toContain('bad response')
    const d = createHttpApi('', {
      fetch: (() => Promise.reject(new TypeError('fail'))) as unknown as typeof fetch,
    })
    const net = await d.gvMe().catch((e: unknown) => e)
    expect(isNetworkError(net)).toBe(true)
  })

  it('does not follow redirects: an expired Access session becomes `unauthenticated` and is announced', async () => {
    const seen: RequestInit[] = []
    const f = (async (_u: string, init: RequestInit) => {
      seen.push(init)
      return { type: 'opaqueredirect', ok: false, status: 0 } as unknown as Response
    }) as unknown as typeof fetch
    const events: string[] = []
    const g = globalThis as unknown as { window?: unknown }
    g.window = { dispatchEvent: (e: Event) => events.push(e.type) }
    try {
      const api = createHttpApi('', { fetch: f })
      await expect(api.gvListClasses()).rejects.toMatchObject({ code: 'unauthenticated' })
      expect(seen[0]?.redirect).toBe('manual')
      expect(events).toEqual([SESSION_EXPIRED_EVENT])
      await expect(api.hsMe()).rejects.toMatchObject({ code: 'unauthenticated' })
      expect(events).toHaveLength(1) // student calls never announce a teacher expiry
    } finally {
      g.window = undefined
    }
  })

  it('keeps the HTTP status, so only a real 501 means "not built yet"', async () => {
    const a = createHttpApi('', {
      fetch: fakeFetch(() => json({ error: { code: 'internal', message: 'not built' } }, 501)).f,
    })
    const e501 = await a.hsListAssignments().catch((e: unknown) => e)
    expect(httpStatus(e501)).toBe(501)
    const b = createHttpApi('', {
      fetch: fakeFetch(() => json({ error: { code: 'internal', message: 'boom' } }, 500)).f,
    })
    expect(httpStatus(await b.hsListAssignments().catch((e: unknown) => e))).toBe(500)
    const c = createHttpApi('', {
      fetch: (() => Promise.reject(new TypeError('x'))) as unknown as typeof fetch,
    })
    expect(httpStatus(await c.hsListAssignments().catch((e: unknown) => e))).toBeNull()
    expect(httpStatus(new Error('x'))).toBeNull()
  })

  describe('streams', () => {
    class FakeES {
      closed = false
      readyState = 1
      onopen: (() => void) | null = null
      onmessage: ((m: MessageEvent) => void) | null = null
      onerror: (() => void) | null = null
      constructor(
        readonly url: string,
        readonly init?: EventSourceInit,
      ) {
        made.push(this)
      }
      close() {
        this.closed = true
      }
    }
    type Made = FakeES
    const made: FakeES[] = []
    const api = () =>
      createHttpApi('http://h', { EventSource: FakeES as unknown as typeof EventSource })
    const msg = (o: unknown) =>
      ({ data: typeof o === 'string' ? o : JSON.stringify(o) }) as MessageEvent

    it('subscribes, parses events and ignores junk', () => {
      made.length = 0
      const got: LiveEvent[] = []
      const off = api().subscribeTv('K7M4QX', (e) => got.push(e))
      const es = made[0] as Made
      expect(es.url).toBe('http://h/api/live/tv/K7M4QX/events')
      es.onmessage?.(msg('not json'))
      es.onmessage?.(msg({ seq: 1, type: 'bogus' }))
      es.onmessage?.(msg({ seq: 2, type: 'lock', locked: true }))
      expect(got).toEqual([{ seq: 2, type: 'lock', locked: true }])
      expect(es.closed).toBe(false)
      off()
      expect(es.closed).toBe(true)
      api().subscribeStudentLive(() => {})
      expect(made[1]?.url).toBe('http://h/api/live/hs/events')
      expect(made[1]?.init?.withCredentials).toBe(true)
    })

    it('closes the stream after `ended` so the browser does not reconnect in a loop', () => {
      made.length = 0
      const got: string[] = []
      api().subscribeStudentLive((e) => got.push(e.type))
      const es = made[0] as Made
      es.onmessage?.(msg({ seq: 1, type: 'ended' }))
      expect(got).toEqual(['ended'])
      expect(es.closed).toBe(true)
    })

    it('reports open, and `closed` only when the browser gave up (not on a temporary drop)', () => {
      made.length = 0
      const status: string[] = []
      api().subscribeTv(
        'NOPE',
        () => {},
        (s) => status.push(s),
      )
      const es = made[0] as Made
      es.onopen?.()
      es.readyState = 0 // CONNECTING: the browser retries by itself
      es.onerror?.()
      expect(status).toEqual(['open'])
      es.readyState = 2 // CLOSED: 404 for an unknown code
      es.onerror?.()
      expect(status).toEqual(['open', 'closed'])
    })
  })
})
