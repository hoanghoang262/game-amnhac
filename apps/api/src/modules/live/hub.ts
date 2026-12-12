import type { LiveEventBody } from './events'

/** In-memory fan-out per live session. Single process; state of record is the database. */

export interface Listener {
  event(e: LiveEventBody): void
  /** The session is over: end the stream. */
  close(): void
}

export class LiveHub {
  private readonly listeners = new Map<string, Set<Listener>>()

  subscribe(sessionId: string, l: Listener): () => void {
    const set = this.listeners.get(sessionId) ?? new Set<Listener>()
    this.listeners.set(sessionId, set)
    set.add(l)
    return () => {
      const s = this.listeners.get(sessionId)
      s?.delete(l)
      if (s?.size === 0) this.listeners.delete(sessionId)
    }
  }

  publish(sessionId: string, e: LiveEventBody): void {
    for (const l of [...(this.listeners.get(sessionId) ?? [])]) l.event(e)
  }

  /** After the final `ended` event: close every stream and forget the session. */
  closeSession(sessionId: string): void {
    const set = this.listeners.get(sessionId)
    this.listeners.delete(sessionId)
    for (const l of [...(set ?? [])]) l.close()
  }

  count(sessionId: string): number {
    return this.listeners.get(sessionId)?.size ?? 0
  }
}
