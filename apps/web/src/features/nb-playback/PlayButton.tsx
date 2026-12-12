import { isEmpty } from '@vonhac/core'
import { Play, Square } from 'lucide-react'
import { useApp } from '@/entities/page'
import { Tip } from '@/shared/ui'
import { startPlayback, stopPlayback, usePlayback } from './playback'

/** Big round red Play button on the page's top-right corner. */
export function PlayButton() {
  const { playing, countingIn } = usePlayback()
  const hasNotes = !isEmpty(useApp((s) => s.piece))
  return (
    <Tip text={playing ? 'Dừng' : 'Phát'} side="bottom">
      <button
        type="button"
        className="play-btn"
        data-coach="play"
        data-playing={playing}
        data-counting={countingIn}
        data-breathe={hasNotes && !playing}
        aria-label={playing ? 'Dừng' : 'Phát'}
        aria-pressed={playing}
        onClick={() => (playing ? stopPlayback() : startPlayback())}
      >
        {playing ? (
          <Square size={34} fill="currentColor" />
        ) : (
          <Play size={40} fill="currentColor" />
        )}
      </button>
    </Tip>
  )
}
