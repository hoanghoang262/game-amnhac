import { describe, expect, it } from 'vitest'
import {
  cookieOf,
  type Harness,
  HOST,
  makeHarness,
  ORIGIN,
  signJwt,
  validClaims,
} from '../../testing/harness'

async function seedClass(h: Harness, opts: { pictureCode?: boolean } = {}) {
  const t = await h.teacher()
  const cls = (await (
    await h.call('POST', '/api/gv/classes', { body: { name: '2A3', grade: 2 }, headers: t })
  ).json()) as {
    id: string
    joinCode: string
  }
  const paste = await h.call('POST', `/api/gv/classes/${cls.id}/roster`, {
    body: { text: 'An\nBình\nChi' },
    headers: t,
  })
  const { created } = (await paste.json()) as { created: { id: string; displayName: string }[] }
  if (opts.pictureCode) {
    await h.call('PATCH', `/api/gv/classes/${cls.id}`, {
      body: { pictureCodeEnabled: true },
      headers: t,
    })
  }
  return { t, cls, students: created }
}

describe('teacher identity (fail closed)', () => {
  it('401s every /api/gv/* route without a token, with a contract error body', async () => {
    const h = await makeHarness()
    for (const [m, p] of [
      ['GET', '/api/gv/me'],
      ['GET', '/api/gv/classes'],
      ['POST', '/api/gv/classes'],
      ['GET', '/api/gv/lessons'],
      ['GET', '/api/gv/anything-else'],
    ] as const) {
      const res = await h.call(m, p, m === 'POST' ? { body: { name: 'x', grade: 1 } } : {})
      expect(res.status, `${m} ${p}`).toBe(401)
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('unauthenticated')
    }
  })
  it('401s a bad token and a token for another audience', async () => {
    const h = await makeHarness()
    const bad = await signJwt(h.key, validClaims(h.clock.now, { aud: ['nope'] }))
    expect(
      (await h.call('GET', '/api/gv/me', { headers: { 'cf-access-jwt-assertion': bad } })).status,
    ).toBe(401)
    expect(
      (await h.call('GET', '/api/gv/me', { headers: { 'cf-access-jwt-assertion': 'junk' } }))
        .status,
    ).toBe(401)
  })
  it('upserts the teacher by email and answers gvMe', async () => {
    const h = await makeHarness()
    const t = await h.teacher('Co.Lan@Example.com')
    const me = await (await h.call('GET', '/api/gv/me', { headers: t })).json()
    expect(me).toEqual({ email: 'co.lan@example.com', displayName: 'co.lan', school: '' })
    await h.call('GET', '/api/gv/me', { headers: t })
    const n = (h.db.prepare('SELECT COUNT(*) AS n FROM teacher').get() as { n: number }).n
    expect(n).toBe(1)
  })
  it('lets the dev bypass in only with env=development', async () => {
    const dev = await makeHarness({}, { env: 'development', devTeacherEmail: 'dev@example.com' })
    const res = await dev.call('GET', '/api/gv/me')
    expect(res.status).toBe(200)
    expect(((await res.json()) as { email: string }).email).toBe('dev@example.com')
  })
  it('production ignores a dev bypass email even if one slips into the config', async () => {
    const prod = await makeHarness({}, { env: 'production', devTeacherEmail: 'dev@example.com' })
    expect((await prod.call('GET', '/api/gv/me')).status).toBe(401)
    const test = await makeHarness({}, { env: 'test', devTeacherEmail: 'dev@example.com' })
    expect((await test.call('GET', '/api/gv/me')).status).toBe(401)
  })
})

describe('teacher authorization (allow-list)', () => {
  it('403s a valid Access identity that is not on the list and creates no teacher row', async () => {
    const h = await makeHarness()
    const stranger = await h.teacher('stranger@example.invalid')
    const res = await h.call('GET', '/api/gv/me', { headers: stranger })
    expect(res.status).toBe(403)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('forbidden')
    expect(
      (
        await h.call('POST', '/api/gv/classes', {
          body: { name: 'x', grade: 1 },
          headers: stranger,
        })
      ).status,
    ).toBe(403)
    const n = (h.db.prepare('SELECT COUNT(*) AS n FROM teacher').get() as { n: number }).n
    expect(n).toBe(0)
  })
  it('matches ignoring case and whitespace in the list and the token', async () => {
    const h = await makeHarness({ VONHAC_TEACHER_EMAILS: '  Cô.Lan@Example.com , x@y.co ' })
    expect(
      (await h.call('GET', '/api/gv/me', { headers: await h.teacher('CÔ.lan@EXAMPLE.com') }))
        .status,
    ).toBe(200)
    expect(
      (await h.call('GET', '/api/gv/me', { headers: await h.teacher('co.lan@example.com') }))
        .status,
    ).toBe(403)
  })
  it('an empty list admits nobody', async () => {
    const h = await makeHarness({ VONHAC_TEACHER_EMAILS: '' })
    expect((await h.call('GET', '/api/gv/me', { headers: await h.teacher() })).status).toBe(403)
  })
})

describe('student join and pick', () => {
  it('joins by code (case and spacing insensitive) and lists the roster without secrets', async () => {
    const h = await makeHarness()
    const { cls } = await seedClass(h)
    const res = await h.call('POST', '/api/hs/join', {
      body: { code: ` ${cls.joinCode.toLowerCase().slice(0, 3)}-${cls.joinCode.slice(3)} ` },
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      class: { name: string }
      roster: Record<string, unknown>[]
      pictureCodeRequired: boolean
    }
    expect(body.class.name).toBe('2A3')
    expect(body.roster).toHaveLength(3)
    expect(Object.keys(body.roster[0] as object).sort()).toEqual([
      'animal',
      'color',
      'displayName',
      'id',
    ])
    expect(body.pictureCodeRequired).toBe(false)
  })
  it('answers class-code-unknown (404) for an unknown code', async () => {
    const h = await makeHarness()
    const res = await h.call('POST', '/api/hs/join', { body: { code: 'ZZZZZZ' } })
    expect(res.status).toBe(404)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      'class-code-unknown',
    )
  })
  it('picks a student, sets a hardened cookie and serves /me and logout', async () => {
    const h = await makeHarness()
    const { cls, students } = await seedClass(h)
    const res = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: students[0]?.id },
    })
    expect(res.status).toBe(200)
    const setCookie = res.headers.get('set-cookie') as string
    expect(setCookie).toMatch(/^vonhac_hs=/)
    expect(setCookie).toMatch(/HttpOnly/i)
    expect(setCookie).toMatch(/SameSite=Lax/i)
    expect(setCookie).not.toMatch(/Secure/i) // test env is plain http
    const cookie = cookieOf(res) as string
    // The cookie holds ids and expiry only: no name, no email.
    const payload = Buffer.from(
      cookie.split('=')[1]?.split('.')[0] as string,
      'base64url',
    ).toString()
    const claims = JSON.parse(payload) as Record<string, unknown>
    expect(Object.keys(claims).sort()).toEqual(['c', 'e', 'g', 's'])
    // Random ids may contain any letters, so check values, not substrings.
    expect(Object.values(claims)).not.toContain('An')
    expect(payload).not.toContain('@')

    const me = await (await h.call('GET', '/api/hs/me', { cookie })).json()
    expect(me).toMatchObject({
      studentId: students[0]?.id,
      classId: cls.id,
      className: '2A3',
      displayName: 'An',
    })

    const out = await h.call('POST', '/api/hs/logout', { cookie })
    expect(await out.json()).toEqual({ ok: true })
    expect(out.headers.get('set-cookie')).toMatch(/Max-Age=0|Expires=/i)
  })
  it('marks the cookie Secure in production', async () => {
    const h = await makeHarness({}, { env: 'production' })
    const { cls, students } = await seedClassProd(h)
    const res = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: students[0]?.id },
    })
    expect(res.headers.get('set-cookie')).toMatch(/Secure/i)
  })
  it('refuses a student of another class (not-found) and an unknown student', async () => {
    const h = await makeHarness()
    const a = await seedClass(h)
    const t = a.t
    const b = (await (
      await h.call('POST', '/api/gv/classes', { body: { name: '3B', grade: 3 }, headers: t })
    ).json()) as { joinCode: string }
    const wrong = await h.call('POST', '/api/hs/pick', {
      body: { code: b.joinCode, studentId: a.students[0]?.id },
    })
    expect(wrong.status).toBe(404)
    expect(wrong.headers.get('set-cookie')).toBeNull()
    expect(
      (
        await h.call('POST', '/api/hs/pick', {
          body: { code: a.cls.joinCode, studentId: 'nobody' },
        })
      ).status,
    ).toBe(404)
  })
  it('rejects a tampered, foreign-signed or expired cookie', async () => {
    const h = await makeHarness()
    const { cls, students } = await seedClass(h)
    const res = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: students[0]?.id },
    })
    const cookie = cookieOf(res) as string
    expect((await h.call('GET', '/api/hs/me', { cookie })).status).toBe(200)

    const [name, value] = cookie.split('=') as [string, string]
    const [body, mac] = value.split('.') as [string, string]
    const forged = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(body, 'base64url').toString()),
        s: students[1]?.id,
      }),
    ).toString('base64url')
    for (const bad of [
      `${forged}.${mac}`,
      `${body}.${mac.slice(0, -2)}AA`,
      `${body}`,
      'garbage.x',
    ]) {
      const r = await h.call('GET', '/api/hs/me', { cookie: `${name}=${bad}` })
      expect(r.status, bad).toBe(401)
    }
    h.clock.now += 15 * 24 * 3600 * 1000
    expect((await h.call('GET', '/api/hs/me', { cookie })).status).toBe(401)
  })
  it('drops the session when the student is deleted', async () => {
    const h = await makeHarness()
    const { t, cls, students } = await seedClass(h)
    const res = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: students[0]?.id },
    })
    const cookie = cookieOf(res) as string
    await h.call('DELETE', `/api/gv/classes/${cls.id}/students/${students[0]?.id}`, { headers: t })
    expect((await h.call('GET', '/api/hs/me', { cookie })).status).toBe(401)
  })
})

async function seedClassProd(h: Harness) {
  // Production has no dev bypass and the Access cookie flow is the same: reuse the signed token.
  return seedClass(h)
}

describe('picture code', () => {
  it('requires the right 4 animals, stores only a hash and never returns it again', async () => {
    const h = await makeHarness()
    const { t, cls, students } = await seedClass(h, { pictureCode: true })
    const sid = students[0]?.id as string
    const issued = await h.call('POST', `/api/gv/classes/${cls.id}/students/${sid}/picture-code`, {
      headers: t,
    })
    const { pictureCode } = (await issued.json()) as { pictureCode: string[] }
    expect(pictureCode).toHaveLength(4)

    const row = h.db.prepare('SELECT picture_hash FROM student WHERE id = ?').get(sid) as {
      picture_hash: string
    }
    expect(row.picture_hash).toMatch(/^scrypt\$/)
    expect(row.picture_hash).not.toContain(pictureCode.join('-'))
    const detail = (await (
      await h.call('GET', `/api/gv/classes/${cls.id}`, { headers: t })
    ).json()) as { students: Record<string, unknown>[] }
    expect(detail.students[0]).toMatchObject({ hasPictureCode: true })
    expect(JSON.stringify(detail)).not.toContain('scrypt')

    const join = (await (
      await h.call('POST', '/api/hs/join', { body: { code: cls.joinCode } })
    ).json()) as { pictureCodeRequired: boolean }
    expect(join.pictureCodeRequired).toBe(true)

    const wrong = await h.call('POST', '/api/hs/pick', {
      body: {
        code: cls.joinCode,
        studentId: sid,
        pictureCode: ['meo', 'meo', 'meo', 'meo'].map((a, i) => (a === pictureCode[i] ? 'ca' : a)),
      },
    })
    expect(wrong.status).toBe(401)
    expect(((await wrong.json()) as { error: { code: string } }).error.code).toBe(
      'bad-picture-code',
    )
    expect(wrong.headers.get('set-cookie')).toBeNull()
    const missing = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: sid },
    })
    expect(missing.status).toBe(401)

    const right = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: sid, pictureCode },
    })
    expect(right.status).toBe(200)
    expect(cookieOf(right)).toBeTruthy()

    // Clearing the code: fail closed (a class that requires codes admits nobody without one).
    expect(
      (
        await h.call('DELETE', `/api/gv/classes/${cls.id}/students/${sid}/picture-code`, {
          headers: t,
        })
      ).status,
    ).toBe(204)
    expect(
      (await h.call('POST', '/api/hs/pick', { body: { code: cls.joinCode, studentId: sid } }))
        .status,
    ).toBe(401)
  })
  it('locks a student out after repeated wrong codes (rate-limited), even for the right code', async () => {
    const h = await makeHarness()
    const { t, cls, students } = await seedClass(h, { pictureCode: true })
    const sid = students[0]?.id as string
    const { pictureCode } = (await (
      await h.call('POST', `/api/gv/classes/${cls.id}/students/${sid}/picture-code`, { headers: t })
    ).json()) as { pictureCode: string[] }
    const wrong = pictureCode.map((a) => (a === 'meo' ? 'ca' : 'meo'))
    for (let i = 0; i < 5; i++) {
      const r = await h.call('POST', '/api/hs/pick', {
        body: { code: cls.joinCode, studentId: sid, pictureCode: wrong },
      })
      expect(r.status).toBe(401)
    }
    const blocked = await h.call('POST', '/api/hs/pick', {
      body: { code: cls.joinCode, studentId: sid, pictureCode },
    })
    expect(blocked.status).toBe(429)
    expect(((await blocked.json()) as { error: { code: string } }).error.code).toBe('rate-limited')
    h.clock.now += 11 * 60_000
    expect(
      (
        await h.call('POST', '/api/hs/pick', {
          body: { code: cls.joinCode, studentId: sid, pictureCode },
        })
      ).status,
    ).toBe(200)
  })
})

describe('rate limits', () => {
  it('stops class-code guessing on join', async () => {
    const h = await makeHarness()
    const ip = { 'cf-connecting-ip': '203.0.113.9' }
    for (let i = 0; i < 15; i++) {
      expect(
        (await h.call('POST', '/api/hs/join', { body: { code: 'ZZZZZZ' }, headers: ip })).status,
      ).toBe(404)
    }
    expect(
      (await h.call('POST', '/api/hs/join', { body: { code: 'ZZZZZZ' }, headers: ip })).status,
    ).toBe(429)
    // another address is unaffected
    expect(
      (
        await h.call('POST', '/api/hs/join', {
          body: { code: 'ZZZZZZ' },
          headers: { 'cf-connecting-ip': '203.0.113.10' },
        })
      ).status,
    ).toBe(404)
  })
  it('limits floods of pick and of TV subscribe per address', async () => {
    const h = await makeHarness()
    const ip = { 'cf-connecting-ip': '198.51.100.7' }
    let last = 0
    for (let i = 0; i < 125; i++) {
      last = (
        await h.call('POST', '/api/hs/pick', {
          body: { code: 'AAAAAA', studentId: 'x' },
          headers: ip,
        })
      ).status
      if (last === 429) break
    }
    expect(last).toBe(429)
    let tv = 0
    for (let i = 0; i < 65; i++) {
      tv = (await h.call('GET', '/api/live/tv/NOPE22/events', { headers: ip })).status
      if (tv === 429) break
    }
    expect(tv).toBe(429)
  })
})

describe('CSRF', () => {
  it('refuses state-changing requests without or with a foreign Origin', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    const body = { name: '1A', grade: 1 }
    expect(
      (await h.call('POST', '/api/gv/classes', { body, headers: t, noOrigin: true })).status,
    ).toBe(403)
    expect(
      (
        await h.call('POST', '/api/gv/classes', {
          body,
          headers: { ...t, origin: 'https://evil.example' },
        })
      ).status,
    ).toBe(403)
    expect(
      (await h.call('POST', '/api/hs/logout', { headers: { origin: 'https://evil.example' } }))
        .status,
    ).toBe(403)
    expect((await h.call('POST', '/api/gv/classes', { body, headers: t })).status).toBe(201)
  })
  it('requires a JSON content type when there is a body', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    const res = await h.app.request(`${ORIGIN}/api/gv/classes`, {
      method: 'POST',
      headers: { host: HOST, origin: ORIGIN, 'content-type': 'text/plain', ...t },
      body: '{"name":"1A","grade":1}',
    })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('invalid-request')
  })
  it('does not apply to safe methods', async () => {
    const h = await makeHarness()
    expect(
      (await h.call('GET', '/api/gv/classes', { headers: await h.teacher(), noOrigin: true }))
        .status,
    ).toBe(200)
  })
  it('accepts the configured extra origin', async () => {
    const h = await makeHarness({ VONHAC_ORIGIN: 'https://vonhac.example.org' })
    const res = await h.call('POST', '/api/hs/logout', {
      headers: { origin: 'https://vonhac.example.org' },
    })
    expect(res.status).toBe(200)
  })
})
