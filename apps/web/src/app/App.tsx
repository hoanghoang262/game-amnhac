import { useEffect, useMemo, useRef, useState } from 'react'
import { startAutosave, useEditor } from '@/entities/score'
import { initPlaybackSync, preparePlayback, stop } from '@/features/playback'
import { Classroom } from '@/pages/classroom'
import { applyArtVars } from '@/shared/assets/art'
import { audio } from '@/shared/audio'
import { ConfirmHost, Toaster, useDialogOpen } from '@/shared/ui'
import type { ToolboxTabId } from '@/widgets/toolbox'
import type { StudioMode } from '@/widgets/top-bar'
import { useShortcuts } from './shortcuts'

/**
 * Vở Nhạc Sáng Tạo V5 Multi-Instrument Creative Studio (mounted at `/` in both offline single-file
 * and platform builds). Call `initLibrary()` before the first render so the last score is open.
 */
export function App() {
  const [mode, setMode] = useState<StudioMode>('compose')
  const [pianoOpen, setPianoOpen] = useState(false)
  const [stageOpen, setStageOpen] = useState(false)
  const [openTab, setOpenTab] = useState<ToolboxTabId | null>(null)
  const [stagePage, setStagePage] = useState(0)

  const theme = useEditor((s) => s.score.decor.theme)
  const dialogOpen = useDialogOpen()

  const openTabRef = useRef(openTab)
  openTabRef.current = openTab
  const stageOpenRef = useRef(stageOpen)
  stageOpenRef.current = stageOpen

  // Inline bundled watercolour raster art into CSS variables on boot (100% offline-safe)
  useEffect(() => {
    applyArtVars()
  }, [])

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
      enabled: !dialogOpen && mode !== 'piano',
      pageBy: (d: 1 | -1) => setStagePage((p) => Math.max(0, p + d)),
      togglePiano: () => {
        if (mode === 'compose') setPianoOpen((o) => !o)
      },
      toggleStage: () => {
        setStageOpen((o) => !o)
      },
      closePanel: () => {
        if (stageOpenRef.current) {
          setStageOpen(false)
          return true
        }
        if (openTabRef.current !== null) {
          setOpenTab(null)
          return true
        }
        return false
      },
    }),
    [dialogOpen, mode],
  )
  useShortcuts(host)

  return (
    <div
      className="classroom-app studio-app"
      data-theme={theme}
      data-piano={pianoOpen ? 'open' : 'closed'}
    >
      <Classroom
        mode={mode}
        onMode={setMode}
        pianoOpen={pianoOpen}
        onPianoOpen={setPianoOpen}
        stageOpen={stageOpen}
        onStageOpen={setStageOpen}
        openTab={openTab}
        onOpenTab={setOpenTab}
        stagePage={stagePage}
        onStagePage={setStagePage}
      />
      <ConfirmHost />
      <Toaster />
    </div>
  )
}
