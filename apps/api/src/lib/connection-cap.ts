/** Counts open connections per key (e.g. SSE streams per address); `acquire` returns a release or null. */
export class ConnectionCap {
  private readonly open = new Map<string, number>()

  acquire(key: string, max: number): (() => void) | null {
    const n = this.open.get(key) ?? 0
    if (n >= max) return null
    this.open.set(key, n + 1)
    let released = false
    return () => {
      if (released) return
      released = true
      const left = (this.open.get(key) ?? 1) - 1
      if (left <= 0) this.open.delete(key)
      else this.open.set(key, left)
    }
  }

  count(key: string): number {
    return this.open.get(key) ?? 0
  }
}
