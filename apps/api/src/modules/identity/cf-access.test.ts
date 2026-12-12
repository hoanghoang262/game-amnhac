import { beforeAll, describe, expect, it } from 'vitest'
import { AUD, makeKey, signJwt, TEAM, type TestKey, validClaims } from '../../testing/harness'
import { AccessDenied, createCfAccessVerifier } from './cf-access'

let key: TestKey
let other: TestKey
beforeAll(async () => {
  key = await makeKey('k1')
  other = await makeKey('k2')
})

function setup(served: () => TestKey[]) {
  const clock = { now: Date.parse('2026-12-11T08:00:00Z') }
  let fetches = 0
  let url = ''
  const fetchImpl = (async (u: string) => {
    fetches += 1
    url = u
    return new Response(JSON.stringify({ keys: served().map((k) => k.jwk) }))
  }) as unknown as typeof fetch
  const verifier = createCfAccessVerifier({
    teamDomain: TEAM,
    audience: AUD,
    fetchImpl,
    now: () => clock.now,
  })
  return { verifier, clock, fetches: () => fetches, url: () => url }
}

describe('Cloudflare Access JWT', () => {
  it('accepts a valid token, lower-cases the email and reads the team certs URL', async () => {
    const s = setup(() => [key])
    const token = await signJwt(key, validClaims(s.clock.now, { email: 'Co.Lan@Example.com' }))
    expect(await s.verifier.verify(token)).toEqual({ email: 'co.lan@example.com' })
    expect(s.url()).toBe(`https://${TEAM}/cdn-cgi/access/certs`)
  })
  it('accepts aud as a plain string', async () => {
    const s = setup(() => [key])
    const token = await signJwt(key, validClaims(s.clock.now, { aud: AUD }))
    await expect(s.verifier.verify(token)).resolves.toBeTruthy()
  })

  const cases: [string, (now: number) => Record<string, unknown>][] = [
    ['wrong aud', (n) => validClaims(n, { aud: ['other'] })],
    ['wrong iss', (n) => validClaims(n, { iss: 'https://evil.cloudflareaccess.com' })],
    ['expired', (n) => validClaims(n, { exp: Math.floor(n / 1000) - 3600 })],
    ['not yet valid', (n) => validClaims(n, { nbf: Math.floor(n / 1000) + 3600 })],
    ['no email (service token)', (n) => ({ ...validClaims(n), email: undefined })],
    ['no exp', (n) => ({ ...validClaims(n), exp: undefined })],
  ]
  for (const [name, claims] of cases) {
    it(`rejects ${name}`, async () => {
      const s = setup(() => [key])
      const token = await signJwt(key, claims(s.clock.now))
      await expect(s.verifier.verify(token)).rejects.toBeInstanceOf(AccessDenied)
    })
  }

  it('tolerates a small clock skew on exp', async () => {
    const s = setup(() => [key])
    const token = await signJwt(
      key,
      validClaims(s.clock.now, { exp: Math.floor(s.clock.now / 1000) - 10 }),
    )
    await expect(s.verifier.verify(token)).resolves.toBeTruthy()
  })
  it('rejects a missing token and garbage', async () => {
    const s = setup(() => [key])
    await expect(s.verifier.verify(undefined)).rejects.toBeInstanceOf(AccessDenied)
    await expect(s.verifier.verify('a.b.c')).rejects.toBeInstanceOf(AccessDenied)
    await expect(s.verifier.verify('nope')).rejects.toBeInstanceOf(AccessDenied)
  })
  it('rejects alg none and HS256 confusion', async () => {
    const s = setup(() => [key])
    const claims = validClaims(s.clock.now)
    for (const alg of ['none', 'HS256']) {
      const token = await signJwt(key, claims, { alg })
      await expect(s.verifier.verify(token)).rejects.toBeInstanceOf(AccessDenied)
    }
  })
  it('rejects a token signed by another key under a known kid, and a tampered payload', async () => {
    const s = setup(() => [key])
    const forged = await signJwt({ ...other, kid: 'k1' }, validClaims(s.clock.now))
    await expect(s.verifier.verify(forged)).rejects.toBeInstanceOf(AccessDenied)
    const good = await signJwt(key, validClaims(s.clock.now))
    const [h, , sig] = good.split('.') as [string, string, string]
    const evil = Buffer.from(
      JSON.stringify(validClaims(s.clock.now, { email: 'x@evil.com' })),
    ).toString('base64url')
    await expect(s.verifier.verify(`${h}.${evil}.${sig}`)).rejects.toBeInstanceOf(AccessDenied)
  })

  it('refreshes the JWKS on an unknown kid, at most once per cooldown', async () => {
    let served = [key]
    const s = setup(() => served)
    await s.verifier.verify(await signJwt(key, validClaims(s.clock.now)))
    expect(s.fetches()).toBe(1)
    served = [key, other]
    const t2 = await signJwt(other, validClaims(s.clock.now))
    await expect(s.verifier.verify(t2)).rejects.toBeInstanceOf(AccessDenied) // cooldown: no refetch
    expect(s.fetches()).toBe(1)
    s.clock.now += 31_000
    await expect(
      s.verifier.verify(await signJwt(other, validClaims(s.clock.now))),
    ).resolves.toBeTruthy()
    expect(s.fetches()).toBe(2)
  })
  it('rejects an unknown kid that the refreshed JWKS still lacks', async () => {
    const s = setup(() => [key])
    const token = await signJwt({ ...other, kid: 'ghost' }, validClaims(s.clock.now))
    await expect(s.verifier.verify(token)).rejects.toBeInstanceOf(AccessDenied)
  })
  it('fails closed when the JWKS endpoint is down', async () => {
    const verifier = createCfAccessVerifier({
      teamDomain: TEAM,
      audience: AUD,
      fetchImpl: (async () => new Response('no', { status: 503 })) as unknown as typeof fetch,
    })
    const token = await signJwt(key, validClaims(Date.now()))
    await expect(verifier.verify(token)).rejects.toBeInstanceOf(AccessDenied)
  })
})
