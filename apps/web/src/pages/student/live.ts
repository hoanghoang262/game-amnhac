import { applyEvent, type PublicLiveSession, type StudentLiveView } from '@vonhac/contracts'
import { useEffect, useState } from 'react'
import { useApi } from '@/shared/api'

export interface StudentLive {
  /** A lesson is running for this class ("Cô đang gọi!"). */
  active: boolean
  /** The teacher covered every tablet. */
  locked: boolean
  session: PublicLiveSession | null
}

const NONE: StudentLive = { active: false, locked: false, session: null }
/** The student stream answers 404 while no lesson runs, so `hsLive` is polled until one does. */
const POLL_MS = 15_000

/** Follow the class's live lesson: poll `hsLive`, and stream (SSE) only while a lesson is live. */
export function useStudentLive(enabled: boolean): StudentLive {
  const api = useApi()
  const [view, setView] = useState<StudentLiveView | null>(null)
  const [session, setSession] = useState<PublicLiveSession | null>(null)
  const [streaming, setStreaming] = useState(false)

  useEffect(() => {
    if (!enabled) {
      setView(null)
      setSession(null)
      setStreaming(false)
      return
    }
    let live = true
    const check = () =>
      api
        .hsLive()
        .then((r) => {
          if (!live) return
          setView(r.live)
          setStreaming(r.live !== null && !r.live.ended)
          setSession((s) => (r.live && s?.id === r.live.sessionId ? s : null))
        })
        .catch(() => {})
    void check()
    const t = setInterval(check, POLL_MS)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [api, enabled])

  useEffect(() => {
    if (!enabled || !streaming) return
    let current: PublicLiveSession | null = null
    let live = true
    const off = api.subscribeStudentLive((e) => {
      current = applyEvent(current, e)
      if (!live) return
      setSession(current)
      if (current?.ended) setStreaming(false)
    })
    return () => {
      live = false
      off()
    }
  }, [api, enabled, streaming])

  if (!enabled) return NONE
  if (session) return { active: !session.ended, locked: session.locked && !session.ended, session }
  if (view) return { active: !view.ended, locked: view.locked && !view.ended, session: null }
  return NONE
}
