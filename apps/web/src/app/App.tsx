import { useEffect, useMemo, useRef, useState } from 'react'
import { startAutosave } from '@/entities/score'
import { initPlaybackSync, preparePlayback, stop } from '@/features/playback'
import { Classroom } from '@/pages/classroom'
import { audio } from '@/shared/audio'
import { ConfirmHost, Toaster, useDialogOpen } from '@/shared/ui'
import type { SidePanelId } from '@/widgets/side-panel'
import { useShortcuts } from './shortcuts'

/**
 * The classroom tool (what `/` mounts in the offline single file and the platform build). Call
 * `initLibrary()` (entities/score) before the first render so the last score is open.
 */
export function App() {
  const [panel, setPanel] = useState<SidePanelId | null>(null)
  const [page, setPage] = useState(0)
  const dialogOpen = useDialogOpen()
  const panelRef = useRef(panel)
  panelRef.current = panel

  // Browsers allow sound only after a gesture: try on every kind of gesture until it runs.
  useEffect(() => {
    const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
    const remove = () => {
      for (const e of events) window.removeEventListener(e, attempt, true)
    }
    function attempt() {
      void audio.unlock().then((running) => {
        if (!running) return
        remove()
        preparePlayback()
      })
    }
    for (const e of events) window.addEventListener(e, attempt, true)
    // build the (silent, suspended) audio graph while idle, so the first Play is light
    const idle = window.requestIdleCallback?.(() => audio.prewarm(), { timeout: 2000 })
    return () => {
      remove()
      if (idle !== undefined) window.cancelIdleCallback(idle)
    }
  }, [])

  useEffect(() => {
    const a = initPlaybackSync()
    const b = startAutosave()
    return () => {
      a()
      b()
      stop()
    }
  }, [])

  const host = useMemo(
    () => ({
      enabled: !dialogOpen,
      pageBy: (d: 1 | -1) => setPage((p) => Math.max(0, p + d)),
      closePanel: () => {
        if (panelRef.current === null) return false
        setPanel(null)
        return true
      },
    }),
    [dialogOpen],
  )
  useShortcuts(host)

  return (
    <div className="classroom-app">
      <Classroom panel={panel} onPanel={setPanel} page={page} onPage={setPage} />
      <ConfirmHost />
      <Toaster />
    </div>
  )
}
