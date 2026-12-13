import { useCallback, useRef, useState } from 'react'
import { getEditor, useEditor } from '@/entities/score'
import { exportScoreToPng } from '@/features/export-png'
import { FullPiano } from '@/widgets/full-piano'
import { LibraryView } from '@/widgets/library-view'
import { PianoStrip } from '@/widgets/piano-strip'
import { type ScorePageInfo, ScoreView } from '@/widgets/score-view'
import { StageMode } from '@/widgets/stage-mode'
import { Toolbox, type ToolboxTabId } from '@/widgets/toolbox'
import { type StudioMode, TopBar } from '@/widgets/top-bar'
import { TransportBar } from '@/widgets/transport-bar'
import './classroom.css'

export interface ClassroomProps {
  mode: StudioMode
  onMode: (mode: StudioMode) => void
  stageOpen: boolean
  onStageOpen: (open: boolean) => void
  openTab: ToolboxTabId | null
  onOpenTab: (tab: ToolboxTabId | null) => void
  stagePage: number
  onStagePage: (page: number) => void
}

/**
 * V6 Behavior-First Storybook Creative Studio Shell (Full-Height 2-Row Grid):
 * - Row 1 (`56px`): TopBar (`Sáng tác` | `Nhạc cụ` | `Thư viện`, Undo/Redo, Trình chiếu, ☰ Menu)
 * - Row 2 (`1fr`, 56px -> 100dvh):
 *   * Compose Mode: Full-Height 3-Tab Push Sidebar (`76px` <-> `304px`, slide-over drawer `<=900px`)
 *     + Scrollable Spiral Notebook Stage with Unified Opaque Sticky Header & Inline Note Ribbon
 *     + Always-Visible Stage-Anchored Floating Playback Capsule inside Col 2 ONLY (ZERO bottom piano!).
 *   * Mode 2 (`Nhạc cụ`): Authentic 5-surface multi-instrument playground.
 *   * Mode 3 (`Thư viện`): Storybook Library Gallery.
 * - Fullscreen Stage / TV Presentation Overlay (`Trình chiếu`).
 */
export function Classroom({
  mode,
  onMode,
  stageOpen,
  onStageOpen,
  openTab,
  onOpenTab,
  stagePage,
  onStagePage,
}: ClassroomProps) {
  const [mobileToolboxOpen, setMobileToolboxOpen] = useState(false)
  const [stageDark, setStageDark] = useState(false)
  const [stageInfo, setStageInfo] = useState<ScorePageInfo>({ pages: 1, perPage: 2, pageOfBar: [] })
  const svgExportRef = useRef<SVGSVGElement | null>(null)
  const scoreTheme = useEditor((s) => s.score.decor.theme)

  const onStageInfo = useCallback((info: ScorePageInfo) => setStageInfo(info), [])

  const handleExportPng = () => {
    void exportScoreToPng(svgExportRef.current, getEditor().score)
  }

  const handleToggleMobileToolbox = () => {
    setMobileToolboxOpen((wasOpen) => {
      const next = !wasOpen
      if (next && openTab === null) onOpenTab('band')
      if (!next) onOpenTab(null)
      return next
    })
  }

  return (
    <div
      className="studio-shell classroom"
      data-mode={mode}
      data-theme={scoreTheme}
      data-sidebar={openTab ? 'open' : 'collapsed'}
    >
      <div className="studio-top">
        <TopBar
          mode={mode}
          onMode={(m) => {
            onMode(m)
            setMobileToolboxOpen(false)
            if (m !== 'compose') onOpenTab(null)
          }}
          onStage={() => {
            onOpenTab(null)
            setMobileToolboxOpen(false)
            onStagePage(0)
            onStageOpen(true)
          }}
          onExportPng={handleExportPng}
          mobileToolboxOpen={mobileToolboxOpen}
          onToggleMobileToolbox={handleToggleMobileToolbox}
        />
      </div>

      {mode === 'compose' && (
        <div className="studio-workspace">
          {mobileToolboxOpen && (
            <div
              className="studio-drawer-backdrop"
              aria-hidden="true"
              onClick={() => {
                setMobileToolboxOpen(false)
                onOpenTab(null)
              }}
            />
          )}
          <Toolbox
            openTab={openTab}
            onOpenTab={onOpenTab}
            mobileOpen={mobileToolboxOpen}
            onMobileClose={() => {
              setMobileToolboxOpen(false)
              onOpenTab(null)
            }}
          />
          <main className="studio-stage cr-stage">
            <ScoreView svgExportRef={svgExportRef} />
            <TransportBar />
          </main>
        </div>
      )}

      {mode === 'piano' && (
        <main className="studio-full-area">
          <FullPiano />
        </main>
      )}

      {mode === 'library' && (
        <main className="studio-full-area">
          <LibraryView onOpened={() => onMode('compose')} />
        </main>
      )}

      <StageMode
        open={stageOpen}
        dark={stageDark}
        onToggleDark={() => setStageDark((d) => !d)}
        page={stagePage}
        pages={stageInfo.pages}
        onPage={onStagePage}
        onClose={() => onStageOpen(false)}
        scoreSlot={
          <ScoreView
            paginated={true}
            page={stagePage}
            onPage={onStagePage}
            onInfo={onStageInfo}
            stageDark={stageDark}
          />
        }
        pianoSlot={<PianoStrip slim={true} />}
      />
    </div>
  )
}
