import { b64url } from './ids'

/** HMAC-SHA256 signed tokens: `<base64url json>.<base64url mac>`. Verification is constant time. */

export interface Signer {
  sign(payload: object): Promise<string>
  /** The payload when the signature is valid, else null. Callers validate the payload shape. */
  verify(token: string): Promise<unknown | null>
}

export function createSigner(secret: string): Signer {
  const key = crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
  return {
    async sign(payload) {
      const body = b64url(new TextEncoder().encode(JSON.stringify(payload)))
      const mac = await crypto.subtle.sign('HMAC', await key, new TextEncoder().encode(body))
      return `${body}.${b64url(new Uint8Array(mac))}`
    },
    async verify(token) {
      const parts = token.split('.')
      if (parts.length !== 2) return null
      const [body, mac] = parts as [string, string]
      try {
        const ok = await crypto.subtle.verify(
          'HMAC',
          await key,
          Buffer.from(mac, 'base64url'),
          new TextEncoder().encode(body),
        )
        return ok ? JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) : null
      } catch {
        return null
      }
    },
  }
}
