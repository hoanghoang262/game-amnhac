import { DatabaseSync } from 'node:sqlite'
import type { Hono } from 'hono'
import { createApp } from '../app'
import { type Config, loadConfig } from '../config/config'
import { configureDb, migrate } from '../db/migrations'
import type { SqlDb } from '../db/sql'
import { b64url } from '../lib/ids'
import type { AppEnv } from '../modules/identity/types'
import { LiveHub } from '../modules/live/hub'

/** Test helpers. Runs under Node (vitest), so SQLite comes from `node:sqlite`, not `bun:sqlite`. */

export const TEAM = 'team.cloudflareaccess.com'
export const AUD = 'aud-tag-123'
export const HOST = 'vonhac.test'
/** The test client's TCP peer; it is a trusted proxy unless a test says `peer`. */
export const PROXY = '10.0.0.1'
export const ORIGIN = `http://${HOST}`

export interface TestKey {
  kid: string
  privateKey: CryptoKey
  jwk: Record<string, unknown>
}

export async function makeKey(kid: string): Promise<TestKey> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as Record<string, unknown>
  return { kid, privateKey: pair.privateKey, jwk: { ...jwk, kid, use: 'sig', alg: 'RS256' } }
}

const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)))

export async function signJwt(
  key: TestKey,
  claims: Record<string, unknown>,
  header: Record<string, unknown> = {},
): Promise<string> {
  const head = enc({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header })
  const body = enc(claims)
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key.privateKey,
    new TextEncoder().encode(`${head}.${body}`),
  )
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`
}

export function validClaims(
  nowMs: number,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  const t = Math.floor(nowMs / 1000)
  return {
    iss: `https://${TEAM}`,
    aud: [AUD],
    email: 'co.lan@example.com',
    iat: t,
    nbf: t - 5,
    exp: t + 3600,
    ...over,
  }
}

export function memoryDb(): SqlDb {
  const db = new DatabaseSync(':memory:') as unknown as SqlDb
  configureDb(db)
  migrate(db)
  return db
}

export interface Harness {
  app: Hono<AppEnv>
  db: SqlDb
  hub: LiveHub
  config: Config
  key: TestKey
  clock: { now: number }
  /** Counts JWKS downloads. */
  jwksFetches: () => number
  /** Replace the keys the stub JWKS endpoint serves. */
  setJwks(keys: TestKey[]): void
  /** Headers of a signed-in teacher (a fresh valid token). */
  teacher(email?: string): Promise<Record<string, string>>
  /** JSON request helper. Same-origin by default. */
  call(
    method: string,
    path: string,
    opts?: {
      body?: unknown
      headers?: Record<string, string>
      cookie?: string
      noOrigin?: boolean
      peer?: string
    },
  ): Promise<Response>
}

export async function makeHarness(
  env: Record<string, string> = {},
  over: Partial<Config> = {},
): Promise<Harness> {
  const key = await makeKey('k1')
  let served = [key]
  let fetches = 0
  const clock = { now: Date.parse('2026-12-11T08:00:00Z') }
  const config: Config = {
    ...loadConfig({
      VONHAC_ENV: 'test',
      CF_ACCESS_TEAM_DOMAIN: TEAM,
      CF_ACCESS_AUD: AUD,
      SESSION_SECRET: 'x'.repeat(40),
      VONHAC_TRUSTED_PROXIES: PROXY,
      VONHAC_TEACHER_EMAILS:
        'co.lan@example.com,a@example.com,b@example.com,alice@example.com,bob@example.com,mallory@example.com',
      ...env,
    }),
    ...over,
  }
  const db = memoryDb()
  const fetchImpl = (async () => {
    fetches += 1
    return new Response(JSON.stringify({ keys: served.map((k) => k.jwk) }), { status: 200 })
  }) as unknown as typeof fetch
  const hub = new LiveHub()
  const app = createApp({ config, db, hub, now: () => clock.now, fetchImpl, heartbeatMs: 50 })

  const h: Harness = {
    app,
    db,
    hub,
    config,
    key,
    clock,
    jwksFetches: () => fetches,
    setJwks: (keys) => {
      served = keys
    },
    teacher: async (email = 'co.lan@example.com') => ({
      'cf-access-jwt-assertion': await signJwt(key, validClaims(clock.now, { email })),
    }),
    call: async (method, path, opts = {}) => {
      const headers: Record<string, string> = { host: HOST, ...opts.headers }
      if (!opts.noOrigin) headers.origin ??= ORIGIN
      if (opts.cookie) headers.cookie = opts.cookie
      const init: RequestInit = { method, headers }
      if (opts.body !== undefined) {
        init.body = JSON.stringify(opts.body)
        headers['content-type'] = 'application/json'
      }
      return app.request(`${ORIGIN}${path}`, init, { peer: opts.peer ?? PROXY })
    },
  }
  return h
}

/** The `name=value` part of the Set-Cookie of a response. */
export function cookieOf(res: Response): string | undefined {
  return res.headers.get('set-cookie')?.split(';')[0]
}
