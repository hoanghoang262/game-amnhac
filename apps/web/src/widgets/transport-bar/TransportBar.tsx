import { MAX_SCORE_BPM, MIN_SCORE_BPM } from '@vonhac/contracts'
import { barCount, hasPickup, setBpm } from '@vonhac/core'
import { useEffect, useRef } from 'react'
import { commit, getEditor, useEditor } from '@/entities/score'
import {
  setLiveBpm,
  setLoop,
  setPauseByPhrase,
  subscribePlayhead,
  togglePlay,
  usePlayback,
} from '@/features/playback'
import { showToast } from '@/shared/lib/toast'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Icon } from '@/shared/ui'
import './transport-bar.css'

/** Custom warm-ink SVG Turtle icon (slow tempo — ZERO OS emoji!). */
function TurtleSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 15c0-4.2 3.2-7 7-7s7 2.8 7 7H5z" fill="currentColor" fillOpacity={0.14} />
      <path d="M19 14c1.3 0 2.5-.6 2.8-1.6.2-.8-.4-1.6-1.3-1.6-.9 0-1.5.7-1.5 1.4" />
      <path d="M7.5 15v2.5M16.5 15v2.5M3.2 14.5L5 15" />
      <path d="M9.5 11.5h5M12 8.2v6.8" strokeOpacity={0.55} />
    </svg>
  )
}

/** Custom warm-ink SVG Rabbit icon (fast tempo — ZERO OS emoji!). */
function RabbitSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9.5 10.5L7.5 4.2c-.3-1 .9-1.7 1.6-.9l3 4.5" />
      <path d="M13 9.8l1.2-5.4c.2-1 1.5-1.1 1.7-.1l.6 5.6" />
      <path
        d="M6.2 17.5c0-3.3 2.5-5.8 6-5.8 3.2 0 5.5 2 5.5 4.6 0 1.4-.9 2.2-2.2 2.2H7.6c-.8 0-1.4-.4-1.4-1z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <circle cx={15.2} cy={14.4} r={0.8} fill="currentColor" stroke="none" />
      <circle cx={5.2} cy={16.5} r={1.3} />
    </svg>
  )
}

function PhrasePauseSvg() {
  return (
    <svg
      viewBox="0 0 20 20"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 5.5h5.5M3 10h5.5M3 14.5h4" />
      <rect x="11.5" y="4.5" width="2.2" height="11" rx="1" fill="currentColor" stroke="none" />
      <rect x="15.3" y="4.5" width="2.2" height="11" rx="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

/**
 * V8 Reusable Playback Transport Bar (with glossy 3D red Play / "▶ Câu N" button,
 * tempo slider, Loop, "Dừng từng câu", Metronome, and live `Ô X / Y` readout).
 * Note: In Compose mode, playback controls are mounted cleanly in the top PaperHeader
 * so ZERO floating capsule blocks the bottom of the music sheet!
 */
export function TransportBar() {
  const bpm = useEditor((s) => s.score.bpm)
  const totalBars = useEditor((s) => {
    const pickup = hasPickup(s.score)
    return Math.max(1, barCount(s.score) - (pickup ? 1 : 0))
  })
  const pickup = useEditor((s) => hasPickup(s.score))
  const playing = usePlayback((p) => p.playing)
  const loop = usePlayback((p) => p.loop)
  const pauseByPhrase = usePlayback((p) => p.pauseByPhrase)
  const phraseIndex = usePlayback((p) => p.phraseIndex)
  const pausedAfterPhrase = usePlayback((p) => p.pausedAfterPhrase)
  const prefs = usePrefs()

  const barCounterRef = useRef<HTMLSpanElement>(null)
  const totalRef = useRef(totalBars)
  totalRef.current = totalBars
  const pickupRef = useRef(pickup)
  pickupRef.current = pickup

  useEffect(() => {
    if (barCounterRef.current && !playing) {
      barCounterRef.current.textContent = `Ô 1 / ${totalBars}`
    }
  }, [totalBars, playing])

  useEffect(() => {
    return subscribePlayhead((ev) => {
      const el = barCounterRef.current
      if (!el) return
      const maxBar = totalRef.current
      if (ev.kind === 'bar') {
        const num = pickupRef.current ? ev.bar : ev.bar + 1
        const shown = Math.max(1, Math.min(maxBar, num))
        el.textContent = `Ô ${shown} / ${maxBar}`
      } else if (ev.kind === 'start' || ev.kind === 'stop') {
        el.textContent = `Ô 1 / ${maxBar}`
      }
    })
  }, [])

  useEffect(() => {
    if (pauseByPhrase && pausedAfterPhrase !== null && !playing) {
      showToast(`Hết Câu ${pausedAfterPhrase + 1} · bấm Phát để nghe Câu ${phraseIndex + 1}`, 2800)
    }
  }, [pauseByPhrase, pausedAfterPhrase, phraseIndex, playing])

  const onTempo = (nextBpm: number) => {
    commit(setBpm(getEditor().score, nextBpm), { history: false })
    setLiveBpm(nextBpm)
  }

  const waitingNextPhrase = !playing && pauseByPhrase && pausedAfterPhrase !== null
  const playText = playing ? 'Dừng' : waitingNextPhrase ? `Câu ${phraseIndex + 1}` : 'Phát'

  return (
    <div
      className="tbar-wrap"
      role="region"
      data-playing={playing ? 'true' : 'false'}
      aria-label="Điều khiển phát nhạc"
    >
      <div className="tbar-pill">
        <button
          type="button"
          className="play-btn tbar-tip"
          data-playing={playing ? 'true' : 'false'}
          data-next-phrase={waitingNextPhrase ? 'true' : undefined}
          data-tip={playing ? 'Dừng (Space)' : 'Phát nhạc (Space)'}
          aria-label={playing ? 'Dừng' : 'Phát'}
          title={playing ? 'Dừng (Space)' : 'Phát nhạc (Space)'}
          onClick={togglePlay}
        >
          <Icon name={playing ? 'dung' : 'phat'} size={22} />
          <span>{playText}</span>
        </button>

        <div className="tbar-tempo tbar-tip" data-tip="Tốc độ nhịp" title="Tốc độ nhịp">
          <span className="tbar-tempo-icon" aria-hidden="true">
            <TurtleSvg />
          </span>
          <input
            type="range"
            className="tempo-slider"
            aria-label="Tốc độ"
            title="Tốc độ nhịp"
            min={MIN_SCORE_BPM}
            max={MAX_SCORE_BPM}
            step={2}
            value={bpm}
            onChange={(e) => onTempo(Number(e.target.value))}
          />
          <span className="tbar-tempo-icon" aria-hidden="true">
            <RabbitSvg />
          </span>
          <span className="bpm" aria-live="off">
            {bpm}
          </span>
        </div>

        <div className="tbar-divider" aria-hidden="true" />

        <button
          type="button"
          className="tbar-chip tbar-tip"
          data-tip="Lặp lại bài"
          aria-label="Lặp lại"
          aria-pressed={loop}
          title="Lặp lại bài"
          onClick={() => setLoop(!loop)}
        >
          <Icon name="lap-lai" size={20} />
          <span className="tbar-chip-label">Lặp</span>
        </button>

        <button
          type="button"
          className="tbar-chip tbar-phrase-chip tbar-tip"
          data-tip="Dừng tự động sau mỗi câu 4 ô"
          aria-label="Dừng từng câu"
          aria-pressed={pauseByPhrase}
          title="Dừng từng câu"
          onClick={() => setPauseByPhrase(!pauseByPhrase)}
        >
          <PhrasePauseSvg />
          <span className="tbar-chip-label">Dừng từng câu</span>
        </button>

        <button
          type="button"
          className="tbar-chip tbar-tip"
          data-tip="Đánh nhịp máy"
          aria-label="Nhịp máy"
          aria-pressed={prefs.metronome}
          title="Đánh nhịp máy"
          onClick={() => setPrefs({ metronome: !prefs.metronome })}
        >
          <Icon name="nhip-may" size={20} />
          <span className="tbar-chip-label">Nhịp máy</span>
        </button>

        <span
          className="tbar-counter-wrap tbar-tip"
          data-tip="Ô nhịp đang phát"
          title="Ô nhịp đang phát"
        >
          <span ref={barCounterRef} className="tbar-bar-counter" aria-live="off">
            Ô 1 / {totalBars}
          </span>
        </span>
      </div>
    </div>
  )
}
