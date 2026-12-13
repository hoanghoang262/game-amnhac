import { insertMotif, MOTIFS, type Motif, soundingMidi } from '@vonhac/core'
import { commit, emitFx, getEditor, REFUSAL_TEXT, showStaff } from '@/entities/score'
import { audio } from '@/shared/audio'
import { showToast } from '@/shared/lib/toast'
import { motifContourDots, motifFirstPitch } from './contour'
import './creative-blocks.css'

export interface MotifListProps {
  className?: string
  onInserted?: (motif: Motif) => void
}

/**
 * Cheerful 2-bar melody "Lego blocks" with rainbow pitch-dot contour previews.
 * Clicking inserts the motif into the score, auditions its opening pitch, and shows a toast.
 */
export function MotifList({ className, onInserted }: MotifListProps) {
  const handleInsert = (motif: Motif) => {
    const { score: current, activeMelodyId } = getEditor()
    const trackId = activeMelodyId || 'melody'
    const res = insertMotif(current, motif.id, undefined, trackId)
    if (!res.ok) {
      emitFx({ kind: 'refused', bar: null, reason: res.reason })
      const text = REFUSAL_TEXT[res.reason]
      if (text) showToast(text, 1800)
      return
    }
    showStaff()
    commit(res.score)

    const first = motifFirstPitch(motif)
    if (first !== null) {
      void audio.unlock()
      const midi = soundingMidi(first, res.score.key, res.score.transpose)
      const inst =
        trackId === 'melody'
          ? res.score.melody.instrument
          : (res.score.extraMelodies.find((m) => m.id === trackId)?.instrument ??
            res.score.melody.instrument)
      audio.noteWith(inst, midi, audio.now() + 0.005, 0.45)
    }

    showToast(`Đã ghép mẫu ${motif.name}!`, 2000)
    onInserted?.(motif)
  }

  return (
    <div
      className={className ? `cb-motif-grid ${className}` : 'cb-motif-grid'}
      role="group"
      aria-label="Mảnh giai điệu gợi ý"
    >
      {MOTIFS.map((motif) => {
        const dots = motifContourDots(motif, 88, 24)
        const points = dots.map((d) => `${d.x},${d.y}`).join(' ')
        return (
          <button
            key={motif.id}
            type="button"
            className="cb-motif-card"
            data-motif={motif.id}
            title={motif.mood}
            onClick={() => handleInsert(motif)}
          >
            <svg
              className="cb-motif-contour"
              viewBox="0 0 88 24"
              aria-hidden="true"
              focusable="false"
            >
              {dots.length > 1 && (
                <polyline
                  points={points}
                  fill="none"
                  stroke="#d4bc8c"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {dots.map((dot) => (
                <circle
                  key={`${motif.id}-${dot.onset}`}
                  cx={dot.x}
                  cy={dot.y}
                  r={dot.d >= 4 ? 3.8 : 3}
                  fill={dot.color}
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              ))}
            </svg>
            <span className="cb-motif-name">{motif.name}</span>
          </button>
        )
      })}
    </div>
  )
}
