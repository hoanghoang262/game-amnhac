/** CSPRNG helpers. Ids carry 128 bits; short codes use an alphabet without look-alike characters. */

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // 31 chars, no I L O 0 1

export function b64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url')
}

export function randomId(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(16)))
}

/** Uniform integer in [0, n) by rejection sampling. */
export function randomIndex(n: number): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n
  const buf = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buf)
    const v = buf[0] as number
    if (v < limit) return v % n
  }
}

export function randomCode(length = 6): string {
  let out = ''
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)]
  return out
}

/** Typed or scanned codes: upper case, only characters of the alphabet. */
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
}
