import type { PublicLiveSession } from '@vonhac/contracts'
import type { LiveEventBody } from './events'
import type { Listener } from './hub'

/**
 * One SSE connection. Each message is `data: <json LiveEvent>`; `seq` counts per connection from 1
 * (the `state` snapshot, always first). Comment lines (`: ping`) keep proxies and Bun from idling
 * the socket out. A client that falls far behind is dropped so it reconnects with a fresh snapshot.
 */

export interface SseOptions {
  snapshot: PublicLiveSession
  subscribe: (l: Listener) => () => void
  heartbeatMs: number
  signal?: AbortSignal
  /** Runs once when the stream ends for any reason (release stream caps here). */
  onClose?: () => void
}

const MAX_BACKLOG = 64

export function sseResponse(o: SseOptions): Response {
  const enc = new TextEncoder()
  let seq = 0
  let timer: ReturnType<typeof setInterval> | undefined
  let unsubscribe: (() => void) | undefined
  let controller!: ReadableStreamDefaultController<Uint8Array>
  let done = false

  const cleanup = () => {
    if (done) return
    done = true
    if (timer) clearInterval(timer)
    unsubscribe?.()
    o.onClose?.()
    try {
      controller.close()
    } catch {
      // already closed or cancelled
    }
  }

  const send = (e: LiveEventBody) => {
    if (done) return
    seq += 1
    controller.enqueue(enc.encode(`data: ${JSON.stringify({ seq, ...e })}\n\n`))
    if ((controller.desiredSize ?? 0) < -MAX_BACKLOG) cleanup()
  }

  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
      send({ type: 'state', session: o.snapshot })
      if (o.snapshot.ended) return cleanup()
      unsubscribe = o.subscribe({
        event(e) {
          send(e)
          if (e.type === 'ended') cleanup()
        },
        close: cleanup,
      })
      timer = setInterval(() => {
        if (!done) controller.enqueue(enc.encode(': ping\n\n'))
      }, o.heartbeatMs)
    },
    cancel: cleanup,
  })
  o.signal?.addEventListener('abort', cleanup)

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
