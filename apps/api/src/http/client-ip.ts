import type { Context } from 'hono'

/**
 * Client address for rate limits and stream caps. `Cf-Connecting-Ip` is honoured only when the TCP
 * peer is a trusted proxy (cloudflared); anyone else could forge the header. Otherwise the peer
 * address itself is the key.
 */
export function createClientIp(trustedProxies: readonly string[]): (c: Context) => string {
  const trusted = new Set(trustedProxies.map(unmap))
  return (c) => {
    const peer = unmap((c.env as { peer?: string } | undefined)?.peer ?? 'unknown')
    if (trusted.has(peer)) return c.req.header('cf-connecting-ip')?.trim() || peer
    return peer
  }
}

/** `::ffff:10.0.0.1` (IPv4-mapped IPv6, as a dual-stack socket reports it) -> `10.0.0.1`. */
const unmap = (addr: string): string => addr.trim().replace(/^::ffff:/i, '')
