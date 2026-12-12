import { useEffect, useRef } from 'react'
import { LibraryPanel } from '@/features/library'
import { SoundPanel } from '@/features/sound-settings'
import { Icon } from '@/shared/ui'
import { SongPanel } from './SongPanel'
import './side-panel.css'

export type SidePanelId = 'sound' | 'song' | 'library'

const TITLES: Record<SidePanelId, string> = { sound: 'Âm thanh', song: 'Bài', library: 'Thư viện' }

/** One panel at a time, sliding in from the right over the score's edge. */
export function SidePanel({ panel, onClose }: { panel: SidePanelId | null; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (panel) ref.current?.focus({ preventScroll: true })
  }, [panel])
  if (!panel) return null
  return (
    <aside
      ref={ref}
      className="side-panel"
      aria-label={TITLES[panel]}
      data-panel={panel}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="sp-head">
        <h2 className="sp-title">{TITLES[panel]}</h2>
        <button type="button" className="tbtn sp-close" aria-label="Đóng" onClick={onClose}>
          <Icon name="dong" size={28} />
        </button>
      </div>
      <div className="sp-body">
        {panel === 'sound' && <SoundPanel />}
        {panel === 'song' && <SongPanel />}
        {panel === 'library' && <LibraryPanel />}
      </div>
    </aside>
  )
}
