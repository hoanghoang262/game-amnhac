import type { webcrypto } from 'node:crypto'

/**
 * Cloudflare Access JWT verification (RS256 via WebCrypto). Keys come from the team's JWKS, cached
 * and refreshed on an unknown `kid` (at most once per cooldown). Any failure rejects: callers fail closed.
 */

export class AccessDenied extends Error {}

export interface CfAccessOptions {
  teamDomain: string
  audience: string
  fetchImpl?: typeof fetch
  /** Unix milliseconds. */
  now?: () => number
  skewSeconds?: number
  jwksTtlMs?: number
  refreshCooldownMs?: number
}

export interface CfAccessVerifier {
  /** Resolves the verified, lower-cased email or throws `AccessDenied`. */
  verify(token: string | undefined): Promise<{ email: string }>
}

interface Jwks {
  keys?: Array<webcrypto.JsonWebKey & { kid?: string }>
}

const ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const

const json = (part: string): Record<string, unknown> => {
  const v: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new AccessDenied('bad segment')
  return v as Record<string, unknown>
}

export function createCfAccessVerifier(opts: CfAccessOptions): CfAccessVerifier {
  const now = opts.now ?? Date.now
  const doFetch = opts.fetchImpl ?? fetch
  const skew = opts.skewSeconds ?? 60
  const ttl = opts.jwksTtlMs ?? 60 * 60 * 1000
  const cooldown = opts.refreshCooldownMs ?? 30_000
  const issuer = `https://${opts.teamDomain}`
  const certsUrl = `${issuer}/cdn-cgi/access/certs`

  let keys = new Map<string, CryptoKey>()
  let fetchedAt = Number.NEGATIVE_INFINITY

  async function refresh(): Promise<void> {
    fetchedAt = now() // also throttles after a failure
    const res = await doFetch(certsUrl, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`)
    const body = (await res.json()) as Jwks
    const next = new Map<string, CryptoKey>()
    for (const jwk of body.keys ?? []) {
      if (jwk.kty !== 'RSA' || !jwk.kid) continue
      try {
        next.set(
          jwk.kid,
          await crypto.subtle.importKey('jwk', { ...jwk, alg: 'RS256' }, ALG, false, ['verify']),
        )
      } catch {
        // One malformed key must not take the others down.
      }
    }
    keys = next
  }

  async function keyFor(kid: string): Promise<CryptoKey | undefined> {
    const age = now() - fetchedAt
    const known = keys.get(kid)
    if (known && age < ttl) return known
    if (age >= cooldown) {
      try {
        await refresh()
      } catch {
        // Keep serving the cached keys; the cooldown stops a retry storm.
      }
    }
    return keys.get(kid)
  }

  return {
    async verify(token) {
      if (!token) throw new AccessDenied('missing token')
      const parts = token.split('.')
      if (parts.length !== 3) throw new AccessDenied('malformed token')
      const [h, p, s] = parts as [string, string, string]
      let header: Record<string, unknown>
      let claims: Record<string, unknown>
      try {
        header = json(h)
        claims = json(p)
      } catch {
        throw new AccessDenied('malformed token')
      }
      if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
        throw new AccessDenied('unsupported algorithm')
      }
      const key = await keyFor(header.kid)
      if (!key) throw new AccessDenied('unknown key')
      const ok = await crypto.subtle.verify(
        ALG,
        key,
        Buffer.from(s, 'base64url'),
        new TextEncoder().encode(`${h}.${p}`),
      )
      if (!ok) throw new AccessDenied('bad signature')

      const t = Math.floor(now() / 1000)
      if (claims.iss !== issuer) throw new AccessDenied('wrong issuer')
      const aud = claims.aud
      if (!(aud === opts.audience || (Array.isArray(aud) && aud.includes(opts.audience)))) {
        throw new AccessDenied('wrong audience')
      }
      if (typeof claims.exp !== 'number' || t - skew >= claims.exp)
        throw new AccessDenied('expired')
      if (claims.nbf !== undefined && (typeof claims.nbf !== 'number' || t + skew < claims.nbf)) {
        throw new AccessDenied('not yet valid')
      }
      const email = claims.email
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new AccessDenied('no email claim')
      }
      return { email: email.toLowerCase() }
    },
  }
}
