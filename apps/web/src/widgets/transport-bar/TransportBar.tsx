import { MAX_SCORE_BPM, MIN_SCORE_BPM } from '@vonhac/contracts'
import { setBpm } from '@vonhac/core'
import { commit, getEditor, useEditor } from '@/entities/score'
import { setLiveBpm, setLoop, togglePlay, usePlayback } from '@/features/playback'
import { Icon } from '@/shared/ui'
import './transport-bar.css'

export interface TransportBarProps {
  onOpenPiano: () => void
}

/**
 * Calm Centered Floating Transport Pill (shown ONLY when the Piano Drawer is closed).
 * Strictly 4 roomy controls: Play/Stop · Tempo slider+BPM · Loop · Mở Đàn.
 */
export function TransportBar({ onOpenPiano }: TransportBarProps) {
  const bpm = useEditor((s) => s.score.bpm)
  const playing = usePlayback((p) => p.playing)
  const loop = usePlayback((p) => p.loop)

  const onTempo = (nextBpm: number) => {
    commit(setBpm(getEditor().score, nextBpm), { history: false })
    setLiveBpm(nextBpm)
  }

  return (
    <footer className="tbar-wrap" data-playing={playing ? 'true' : 'false'}>
      <div className="tbar-pill">
        <button
          type="button"
          className="play-btn"
          data-playing={playing ? 'true' : 'false'}
          aria-label={playing ? 'Dừng' : 'Phát'}
          title={playing ? 'Dừng (Space)' : 'Phát cả ban nhạc (Space)'}
          onClick={togglePlay}
        >
          <Icon name={playing ? 'dung' : 'phat'} size={22} />
          <span>{playing ? 'Dừng' : 'Phát'}</span>
        </button>

        <div className="tbar-tempo">
          <span className="tbar-tempo-icon" aria-hidden="true">
            <Icon name="toc-do" size={20} />
          </span>
          <input
            type="range"
            className="tempo-slider"
            aria-label="Tốc độ"
            min={MIN_SCORE_BPM}
            max={MAX_SCORE_BPM}
            step={2}
            value={bpm}
            onChange={(e) => onTempo(Number(e.target.value))}
          />
          <span className="bpm" aria-live="off">
            {bpm}
          </span>
        </div>

        <button
          type="button"
          className="tbar-chip"
          aria-label="Lặp lại"
          aria-pressed={loop}
          title="Lặp lại bài"
          onClick={() => setLoop(!loop)}
        >
          <Icon name="lap-lai" size={20} />
        </button>

        <button
          type="button"
          className="tbar-piano-btn"
          aria-expanded={false}
          aria-label="Mở đàn"
          onClick={onOpenPiano}
        >
          <Icon name="dan" size={20} />
          <span>Mở đàn</span>
        </button>
      </div>
    </footer>
  )
}
