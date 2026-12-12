import { useCallback, useState } from 'react'
import { usePrefs } from '@/shared/settings/prefs'
import { Dock } from '@/widgets/dock'
import { OverviewStrip } from '@/widgets/overview-strip'
import { PianoStrip } from '@/widgets/piano-strip'
import { type ScorePageInfo, ScoreView } from '@/widgets/score-view'
import { SidePanel, type SidePanelId } from '@/widgets/side-panel'
import { TopBar } from '@/widgets/top-bar'
import './classroom.css'

/**
 * The classroom screen (16:9, one screen): top bar, overview strip, the score on paper, the dock,
 * the rainbow piano. Panels slide in from the right, one at a time. While playing, the dock fades,
 * the paper grows a little and the current bar, notes, keys and pictures light up. (The playing
 * state is set on the dock and the paper only, never on the root: a root attribute would restyle
 * the whole drawn score.)
 */
export function Classroom({
  panel,
  onPanel,
  page,
  onPage,
}: {
  panel: SidePanelId | null
  onPanel: (p: SidePanelId | null) => void
  page: number
  onPage: (p: number) => void
}) {
  const pianoOpen = usePrefs().dockOpen
  const [info, setInfo] = useState<ScorePageInfo>({ pages: 1, perPage: 2, pageOfBar: [] })
  const onInfo = useCallback((i: ScorePageInfo) => setInfo(i), [])
  return (
    <div
      className="classroom"
      data-piano={pianoOpen ? 'open' : 'closed'}
      data-panel={panel ? 'open' : undefined}
    >
      <div className="cr-top">
        <TopBar panel={panel} onPanel={onPanel} />
      </div>
      <div className="cr-overview">
        <OverviewStrip page={page} pageOfBar={info.pageOfBar} onPage={onPage} />
      </div>
      <main className="cr-stage">
        <ScoreView page={page} onPage={onPage} onInfo={onInfo} growRoom={40} />
      </main>
      <SidePanel panel={panel} onClose={() => onPanel(null)} />
      <div className="cr-dock">
        <Dock />
      </div>
      <div className="cr-piano">
        <PianoStrip />
      </div>
    </div>
  )
}
