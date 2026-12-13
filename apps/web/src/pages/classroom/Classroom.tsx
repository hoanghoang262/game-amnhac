import { useCallback, useRef, useState } from 'react'
import { getEditor, useEditor } from '@/entities/score'
import { exportScoreToPng } from '@/features/export-png'
import { recordMidiNote, toggleRecording, useRecording } from '@/features/piano-record'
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
  pianoOpen: boolean
  onPianoOpen: (open: boolean) => void
  stageOpen: boolean
  onStageOpen: (open: boolean) => void
  openTab: ToolboxTabId | null
  onOpenTab: (tab: ToolboxTabId | null) => void
  stagePage: number
  onStagePage: (page: number) => void
}

/**
 * V5 Storybook Watercolour Creative Studio Shell:
 * - Slim 52px TopNav (`Sáng tác` | `Đàn lớn` | `Thư viện`, Undo/Redo, Stage, Menu)
 * - Compose Mode: 64px Wooden Left Icon Rail + Floating Flyout Layer + Scrollable Spiral Notebook
 *   + ONE Unified Bottom Region (floating 4-item pill when piano closed; flush 3D wooden rainbow
 *   piano with single 38px wooden rail when open — ZERO double bottom bars!)
 * - Full Piano Mode (`Đàn lớn`) & Storybook Library Gallery (`Thư viện`)
 * - Fullscreen Stage / TV Presentation Overlay (`Trình chiếu`)
 */
export function Classroom({
  mode,
  onMode,
  pianoOpen,
  onPianoOpen,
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
  const recording = useRecording()
  const scoreTheme = useEditor((s) => s.score.decor.theme)

  const onStageInfo = useCallback((info: ScorePageInfo) => setStageInfo(info), [])

  const handleExportPng = () => {
    void exportScoreToPng(svgExportRef.current, getEditor().score)
  }

  return (
    <div
      className="studio-shell classroom"
      data-mode={mode}
      data-theme={scoreTheme}
      data-piano={pianoOpen ? 'open' : 'closed'}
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
            onStagePage(0)
            onStageOpen(true)
          }}
          onExportPng={handleExportPng}
          mobileToolboxOpen={mobileToolboxOpen}
          onToggleMobileToolbox={() => setMobileToolboxOpen((o) => !o)}
        />
      </div>

      {mode === 'compose' && (
        <>
          <div className="studio-workspace">
            {mobileToolboxOpen && (
              <div
                className="studio-drawer-backdrop"
                aria-hidden="true"
                onClick={() => setMobileToolboxOpen(false)}
              />
            )}
            <Toolbox
              openTab={openTab}
              onOpenTab={onOpenTab}
              onOpenPianoAndRecord={() => {
                onPianoOpen(true)
                if (!recording) toggleRecording()
              }}
              onExportPng={handleExportPng}
              mobileOpen={mobileToolboxOpen}
              onMobileClose={() => setMobileToolboxOpen(false)}
            />
            <main className="studio-stage cr-stage">
              <ScoreView svgExportRef={svgExportRef} />
            </main>
          </div>

          <div className="studio-bottom">
            {pianoOpen ? (
              <PianoStrip
                open={true}
                onOpenChange={onPianoOpen}
                recording={recording}
                onToggleRecording={toggleRecording}
                onNotePress={(midi) => {
                  recordMidiNote(midi)
                }}
              />
            ) : (
              <TransportBar onOpenPiano={() => onPianoOpen(true)} />
            )}
          </div>
        </>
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
