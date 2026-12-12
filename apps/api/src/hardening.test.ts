import { describe, expect, it } from 'vitest'
import { loadConfig } from './config/config'
import { createCfAccessVerifier } from './modules/identity/cf-access'
import {
  cookieOf,
  type Harness,
  makeHarness,
  makeKey,
  signJwt,
  TEAM,
  validClaims,
} from './testing/harness'

const json = async <T>(r: Response) => (await r.json()) as T

async function classWithStudent(h: Harness, pictureCode = false) {
  const t = await h.teacher()
  const cls = await json<{ id: string; joinCode: string }>(
    await h.call('POST', '/api/gv/classes', { body: { name: '2A', grade: 2 }, headers: t }),
  )
  const r = await json<{ created: { id: string }[] }>(
    await h.call('POST', `/api/gv/classes/${cls.id}/roster`, {
      body: { names: ['An'] },
      headers: t,
    }),
  )
  if (pictureCode) {
    await h.call('PATCH', `/api/gv/classes/${cls.id}`, {
      body: { pictureCodeEnabled: true },
      headers: t,
    })
  }
  return { t, cls, sid: (r.created[0] as { id: string }).id }
}

describe('client address trust', () => {
  it('ignores Cf-Connecting-Ip from an untrusted peer (cannot dodge rate limits)', async () => {
    const h = await makeHarness()
    let last = 0
    for (let i = 0; i < 20; i++) {
      last = (
        await h.call('POST', '/api/hs/join', {
          body: { code: 'ZZZZZZ' },
          peer: '203.0.113.50',
          headers: { 'cf-connecting-ip': `198.51.100.${i}`, 'x-real-ip': `192.0.2.${i}` },
        })
      ).status
    }
    expect(last).toBe(429)
  })
  it('believes the header from a trusted proxy', async () => {
    const h = await makeHarness()
    for (let i = 0; i < 15; i++) {
      await h.call('POST', '/api/hs/join', {
        body: { code: 'ZZZZZZ' },
        headers: { 'cf-connecting-ip': '198.51.100.1' },
      })
    }
    const other = await h.call('POST', '/api/hs/join', {
      body: { code: 'ZZZZZZ' },
      headers: { 'cf-connecting-ip': '198.51.100.2' },
    })
    expect(other.status).toBe(404)
  })
  it('matches an IPv4-mapped peer (::ffff:a.b.c.d) against the plain address', async () => {
    const h = await makeHarness()
    for (let i = 0; i < 15; i++) {
      await h.call('POST', '/api/hs/join', {
        body: { code: 'ZZZZZZ' },
        peer: '::ffff:10.0.0.1',
        headers: { 'cf-connecting-ip': '198.51.100.1' },
      })
    }
    const other = await h.call('POST', '/api/hs/join', {
      body: { code: 'ZZZZZZ' },
      peer: '::ffff:10.0.0.1',
      headers: { 'cf-connecting-ip': '198.51.100.2' },
    })
    expect(other.status).toBe(404) // header believed, so a different client key
  })
  it('production refuses to start without trusted proxies', () => {
    const prod = {
      VONHAC_ENV: 'production',
      CF_ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com',
      CF_ACCESS_AUD: 'aud',
      SESSION_SECRET: 's'.repeat(40),
      VONHAC_DB: '/x.sqlite',
      VONHAC_TEACHER_EMAILS: 'a@x.co',
    }
    expect(() => loadConfig(prod)).toThrow(/VONHAC_TRUSTED_PROXIES/)
    expect(loadConfig({ ...prod, VONHAC_TRUSTED_PROXIES: '192.0.2.3' }).trustedProxies).toEqual([
      '192.0.2.3',
    ])
  })
  it('parses trusted proxies and host from the environment', () => {
    const c = loadConfig({
      VONHAC_ENV: 'test',
      VONHAC_TRUSTED_PROXIES: ' 192.0.2.3 ,192.0.2.4',
      VONHAC_HOST: '127.0.0.1',
    })
    expect(c.trustedProxies).toEqual(['192.0.2.3', '192.0.2.4'])
    expect(c.host).toBe('127.0.0.1')
    expect(loadConfig({ VONHAC_ENV: 'test' }).host).toBe('0.0.0.0')
  })
})

describe('picture code generations', () => {
  it('a reset ends the sessions signed with the old code', async () => {
    const h = await makeHarness()
    const { t, cls, sid } = await classWithStudent(h, true)
    const url = `/api/gv/classes/${cls.id}/students/${sid}/picture-code`
    const first = await json<{ pictureCode: string[] }>(await h.call('POST', url, { headers: t }))
    const login = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: sid, pictureCode: first.pictureCode },
    })
    const cookie = cookieOf(login) as string
    expect((await h.call('GET', '/api/hs/me', { cookie })).status).toBe(200)
    await h.call('POST', url, { headers: t }) // reset
    expect((await h.call('GET', '/api/hs/me', { cookie })).status).toBe(401)
  })
  it('fails closed: a class that requires codes rejects a student with no code issued', async () => {
    const h = await makeHarness()
    const { cls, sid } = await classWithStudent(h, true)
    const r = await h.call('POST', '/api/hs/pick', { body: { code: cls.joinCode, studentId: sid } })
    expect(r.status).toBe(401)
    expect((await json<{ error: { code: string } }>(r)).error.code).toBe('bad-picture-code')
    expect(r.headers.get('set-cookie')).toBeNull()
  })
})

describe('SSE caps', () => {
  async function live(h: Harness) {
    const { t, cls, sid } = await classWithStudent(h)
    const lesson = await json<{ id: string }>(
      await h.call('POST', '/api/gv/lessons', {
        body: { title: 'L', steps: [{ id: 's', type: 'chao-lop', title: 'x' }] },
        headers: t,
      }),
    )
    const session = await json<{ tvCode: string }>(
      await h.call('POST', `/api/gv/lessons/${lesson.id}/live`, {
        body: { classId: cls.id },
        headers: t,
      }),
    )
    const pick = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: sid },
    })
    return { t, session, cookie: cookieOf(pick) as string }
  }

  it('caps TV streams per address and frees a slot when a stream closes', async () => {
    const h = await makeHarness()
    const { session } = await live(h)
    const open: Response[] = []
    for (let i = 0; i < 10; i++) {
      const r = await h.call('GET', `/api/live/tv/${session.tvCode}/events`)
      expect(r.status).toBe(200)
      open.push(r)
    }
    const over = await h.call('GET', `/api/live/tv/${session.tvCode}/events`)
    expect(over.status).toBe(429)
    await open[0]?.body?.cancel()
    expect((await h.call('GET', `/api/live/tv/${session.tvCode}/events`)).status).toBe(200)
    for (const r of open) await r.body?.cancel().catch(() => {})
  })
  it('caps student streams per student', async () => {
    const h = await makeHarness()
    const { cookie } = await live(h)
    const open: Response[] = []
    for (let i = 0; i < 3; i++) {
      const r = await h.call('GET', '/api/live/hs/events', { cookie })
      expect(r.status).toBe(200)
      open.push(r)
    }
    expect((await h.call('GET', '/api/live/hs/events', { cookie })).status).toBe(429)
    for (const r of open) await r.body?.cancel()
    expect((await h.call('GET', '/api/live/hs/events', { cookie })).status).toBe(200)
  })
})

describe('/gv and /api/gv gate on normalised paths', () => {
  it('denies encoded, upper-case and double-slash spellings without a token', async () => {
    const h = await makeHarness()
    for (const p of [
      '/%67v',
      '/%67v/lop',
      '/GV',
      '/Gv/x',
      '//gv',
      '//api/gv/classes',
      '/api//gv/classes',
      '/API/GV/classes',
      '/%61pi/gv/me',
    ]) {
      const r = await h.call('GET', p)
      expect([401, 403], p).toContain(r.status)
    }
  })
  it('still serves an authenticated teacher on the plain path', async () => {
    const h = await makeHarness()
    expect((await h.call('GET', '/api/gv/classes', { headers: await h.teacher() })).status).toBe(
      200,
    )
  })
})

describe('JWKS import', () => {
  it('skips a malformed key and still verifies with the good one', async () => {
    const good = await makeKey('good')
    const bad = { kty: 'RSA', kid: 'bad', n: '!!', e: 'AQAB' }
    const now = Date.parse('2026-12-11T08:00:00Z')
    const verifier = createCfAccessVerifier({
      teamDomain: TEAM,
      audience: 'aud-tag-123',
      now: () => now,
      fetchImpl: (async () =>
        new Response(JSON.stringify({ keys: [bad, good.jwk] }))) as unknown as typeof fetch,
    })
    const token = await signJwt(good, validClaims(now))
    await expect(verifier.verify(token)).resolves.toMatchObject({ email: 'co.lan@example.com' })
  })
})

describe('ended sessions', () => {
  it('keep their TV link for 2 hours, then 404', async () => {
    const h = await makeHarness()
    const { t, cls } = await classWithStudent(h)
    const lesson = await json<{ id: string }>(
      await h.call('POST', '/api/gv/lessons', {
        body: { title: 'L', steps: [{ id: 's', type: 'chao-lop', title: 'x' }] },
        headers: t,
      }),
    )
    const s = await json<{ id: string; tvCode: string }>(
      await h.call('POST', `/api/gv/lessons/${lesson.id}/live`, {
        body: { classId: cls.id },
        headers: t,
      }),
    )
    await h.call('POST', `/api/gv/live/${s.id}/command`, { body: { type: 'end' }, headers: t })
    h.clock.now += 3600_000
    const within = await h.call('GET', `/api/live/tv/${s.tvCode}/events`)
    expect(within.status).toBe(200)
    await within.body?.cancel()
    h.clock.now += 2 * 3600_000
    expect((await h.call('GET', `/api/live/tv/${s.tvCode}/events`)).status).toBe(404)
  })
})
