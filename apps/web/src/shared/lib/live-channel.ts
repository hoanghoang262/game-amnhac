import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnimalId } from '@/shared/assets/proto'
import { LESSON_STEPS, type StepType } from '@/shared/mock/data'

/**
 * Mock "real-time" between the teacher live panel, the TV tab and the student tab, using a
 * BroadcastChannel (the real system will use SSE, see docs/platform-design.md section 3.3).
 * The teacher tab is the host: it owns the state and broadcasts it on every change.
 */
export interface LiveState {
  /** The lesson is running (students see "Cô đang gọi!"). */
  active: boolean
  stepIndex: number
  /** The lesson script being run. */
  steps: { id: string; type: StepType; title: string }[]
  className: string
  locked: boolean
  scores: number[]
  /** Epoch ms when the countdown ends, or null when not running. */
  countdownEnd: number | null
  /** Anything the teacher pushed to student tablets. */
  pushed: string | null
  /** TV colour theme (the teacher chooses; the projected screen has no switch). */
  tvTheme: 'light' | 'dark'
  /** The student paper the teacher sent to the TV ("Chiếu bài hay"). */
  showcase: {
    name: string
    animal: AnimalId
    tint: number
    stars: number
    grade: 1 | 2 | 3
    idx: number
  } | null
  /** Revision counter so receivers can ignore stale states. */
  rev: number
}

export const INITIAL_LIVE: LiveState = {
  active: false,
  stepIndex: 0,
  steps: LESSON_STEPS.map((s) => ({ id: s.id, type: s.type, title: s.title })),
  className: '2A3',
  locked: false,
  scores: [12, 9, 14, 10],
  countdownEnd: null,
  pushed: null,
  tvTheme: 'light',
  showcase: null,
  rev: 0,
}

const NAME = 'vonhac-proto-live'
const KEY = 'vonhac-proto-live:state'

type Msg = { kind: 'state'; state: LiveState } | { kind: 'hello' }

function channel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME)
}

function stored(): LiveState {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...INITIAL_LIVE, ...(JSON.parse(raw) as Partial<LiveState>) } : INITIAL_LIVE
  } catch {
    return INITIAL_LIVE
  }
}

/** Teacher side: owns and publishes the live state. */
export function useLiveHost(): [LiveState, (patch: Partial<LiveState>) => void] {
  const [state, setState] = useState<LiveState>(stored)
  const ref = useRef(state)
  const ch = useRef<BroadcastChannel | null>(null)
  ref.current = state

  useEffect(() => {
    const c = channel()
    ch.current = c
    if (!c) return
    c.onmessage = (e: MessageEvent<Msg>) => {
      if (e.data.kind === 'hello')
        c.postMessage({ kind: 'state', state: ref.current } satisfies Msg)
      // Another tab (e.g. the grading inbox) changed the live state: adopt it if newer.
      else if (e.data.kind === 'state' && e.data.state.rev > ref.current.rev) {
        ref.current = e.data.state
        setState(e.data.state)
      }
    }
    c.postMessage({ kind: 'state', state: ref.current } satisfies Msg)
    return () => {
      c.close()
      ch.current = null
    }
  }, [])

  const update = useCallback((patch: Partial<LiveState>) => {
    const next = { ...ref.current, ...patch, rev: ref.current.rev + 1 }
    ref.current = next
    setState(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* private mode: ignore */
    }
    // After unmount the shared channel is closed; send the last state (e.g. "ended") on a short-lived one.
    const c = ch.current ?? channel()
    c?.postMessage({ kind: 'state', state: next } satisfies Msg)
    if (c && c !== ch.current) c.close()
  }, [])

  return [state, update]
}

/** TV / student side: follows the teacher's state. */
export function useLiveFollower(): LiveState {
  const [state, setState] = useState<LiveState>(stored)
  useEffect(() => {
    const c = channel()
    if (!c) return
    c.onmessage = (e: MessageEvent<Msg>) => {
      if (e.data.kind === 'state') setState(e.data.state)
    }
    c.postMessage({ kind: 'hello' } satisfies Msg)
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setState(stored())
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      c.close()
    }
  }, [])
  return state
}

/** Change the live state from a screen that is not the live panel (e.g. "Chiếu lên TV" in the inbox). */
export function pushToLive(patch: Partial<LiveState>): void {
  const next = { ...stored(), ...patch }
  next.rev = stored().rev + 1
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  const c = channel()
  c?.postMessage({ kind: 'state', state: next } satisfies Msg)
  c?.close()
}
