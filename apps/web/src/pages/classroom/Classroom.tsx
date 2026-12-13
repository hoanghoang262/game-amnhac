import { useCallback, useRef, useState } from 'react'
import { getEditor, newBlankScore, useEditor } from '@/entities/score'
import { exportScoreToPng } from '@/features/export-png'
import { FullPiano } from '@/widgets/full-piano'
import { HomeHub } from '@/widgets/home-hub'
import { LibraryView } from '@/widgets/library-view'
import { MusicPet } from '@/widgets/music-pet'
import { PianoStrip } from '@/widgets/piano-strip'
import { type ScorePageInfo, ScoreView } from '@/widgets/score-view'
import { StageMode } from '@/widgets/stage-mode'
import { Toolbox, type ToolboxTabId } from '@/widgets/toolbox'
import { type StudioMode, TopBar } from '@/widgets/top-bar'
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
 * V8 Jigsaw Storybook Creative Studio Shell (Full-Height 2-Row Grid):
 * - Row 1 (`66px`): TopBar (`Sáng tác` | `Nhạc cụ` | `Thư viện`, Undo/Redo, Lưu, Trình chiếu, ☰ Menu)
 * - Row 2 (`minmax(0, 1fr)`, 66px -> 100dvh):
 *   * Compose Mode: Honey-Oak Wooden Jigsaw Tray (`72px` collapsed <-> `258px` expanded, slide-over `<=900px`)
 *     + Crisp Pure-White Spiral Storybook Sheet (blank-sheet drag-and-drop assembly + phrase playback)
 *     + Always-Visible Stage-Anchored Floating Playback Capsule with "Dừng từng câu".
 *   * Mode 2 (`Nhạc cụ`): Interactive multi-instrument playground.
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
      if (next && openTab === null) onOpenTab('build')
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

      {mode === 'home' && (
        <main className="studio-full-area studio-home-area">
          <HomeHub
            onOpenCompose={() => onMode('compose')}
            onOpenBlankCompose={() => {
              newBlankScore()
              onMode('compose')
            }}
            onOpenInstruments={() => onMode('piano')}
            onOpenLibrary={() => onMode('library')}
          />
        </main>
      )}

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

      {(mode === 'compose' || mode === 'piano') && !stageOpen && <MusicPet mode={mode} />}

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
