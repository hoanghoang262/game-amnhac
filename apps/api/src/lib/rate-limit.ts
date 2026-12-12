/** In-memory fixed-window counters (single process). Keys are free-form, e.g. `join:<ip>`. */

interface Window {
  count: number
  resetAt: number
}

export class RateLimiter {
  private readonly windows = new Map<string, Window>()

  constructor(private readonly now: () => number) {}

  /** Count one hit; true while the key is within `limit` hits per `windowMs`. */
  take(key: string, limit: number, windowMs: number): boolean {
    return this.record(key, windowMs) <= limit
  }

  /** Count one hit and return the count in the current window. */
  record(key: string, windowMs: number): number {
    const t = this.now()
    if (this.windows.size > 10_000) this.prune(t)
    let w = this.windows.get(key)
    if (!w || w.resetAt <= t) {
      w = { count: 0, resetAt: t + windowMs }
      this.windows.set(key, w)
    }
    w.count += 1
    return w.count
  }

  /** True when the key already used up `limit` hits in the live window (does not count). */
  isLimited(key: string, limit: number): boolean {
    const w = this.windows.get(key)
    return !!w && w.resetAt > this.now() && w.count >= limit
  }

  private prune(t: number): void {
    for (const [k, w] of this.windows) if (w.resetAt <= t) this.windows.delete(k)
  }
}
