import { BEAT_PRESETS, MOTIFS } from '@vonhac/core'
import { useState } from 'react'
import { BeatPresetList, MotifList } from '@/features/creative-blocks'

/**
 * Tab 2 ("Ghép mẫu"): dedicated, spacious pattern & motif workshop.
 * Clean 2-pill sub-switch between `Mẫu nhịp (6)` and `Câu nhạc (8)` with full readable text.
 */
export function PatternsTab() {
  const [subTab, setSubTab] = useState<'beats' | 'motifs'>('beats')

  return (
    <div className="tbx-stack">
      <div className="tbx-subtabs" role="tablist" aria-label="Chọn loại mẫu">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'beats'}
          className="tbx-subtab"
          onClick={() => setSubTab('beats')}
        >
          Mẫu nhịp ({BEAT_PRESETS.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'motifs'}
          className="tbx-subtab"
          onClick={() => setSubTab('motifs')}
        >
          Câu nhạc ({MOTIFS.length})
        </button>
      </div>

      {subTab === 'beats' ? <BeatPresetList /> : <MotifList />}
    </div>
  )
}
