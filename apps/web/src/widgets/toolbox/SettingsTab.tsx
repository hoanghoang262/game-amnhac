import {
  type KeySig,
  MAX_SCORE_BARS,
  MAX_TRANSPOSE,
  MIN_TRANSPOSE,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addBar,
  barCount,
  hasPickup,
  removeBar,
  setKey,
  setPickup,
  setTempoWord,
  setTimeSig,
  setTranspose,
  setVolume,
} from '@vonhac/core'
import { apply, commit, getEditor, setMuted, useEditor } from '@/entities/score'
import { setLiveTrack } from '@/features/playback'
import { melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { InstrumentArt } from '@/shared/ui'

const TIME_SIGS: ScoreTimeSig[] = ['2/4', '3/4', '4/4']
const KEYS: { id: KeySig; short: string; label: string; acc: string }[] = [
  { id: 'C', short: 'Đô', label: 'Đô trưởng', acc: '' },
  { id: 'G', short: 'Son', label: 'Son trưởng', acc: '♯' },
  { id: 'F', short: 'Pha', label: 'Pha trưởng', acc: '♭' },
  { id: 'D', short: 'Rê', label: 'Rê trưởng', acc: '♯♯' },
]
const TEMPO_WORDS = ['Vui tươi', 'Vừa phải', 'Chậm rãi', 'Nhanh vừa', 'Tha thiết']

/** Flyout 4 ("Cài đặt"): meter, key, bar count, pickup, tempo words, per-track mixer & transpose. */
export function SettingsTab() {
  const score = useEditor((s) => s.score)
  const muted = useEditor((s) => s.muted)
  const prefs = usePrefs()

  const pickup = hasPickup(score)
  const normalBars = barCount(score) - (pickup ? 1 : 0)

  const handleAddBars = (count: number) => {
    let cur = getEditor().score
    let changed = false
    for (let i = 0; i < count; i++) {
      const r = addBar(cur)
      if (!r.ok) {
        if (!changed) apply(r)
        break
      }
      cur = r.score
      changed = true
    }
    if (changed) commit(cur)
  }

  const handleRemoveBar = () => {
    const s = getEditor().score
    apply(removeBar(s, barCount(s) - 1))
  }

  const handleVolume = (trackId: 'melody' | string, value: number) => {
    commit(setVolume(getEditor().score, trackId, value), { history: false })
    setLiveTrack(trackId, { volume: value })
  }

  const handleMute = (trackId: string) => {
    const next = !muted[trackId]
    setMuted(trackId, next)
    setLiveTrack(trackId, { muted: next })
  }

  const allMelodies = [
    { id: 'melody', instrument: score.melody.instrument, vol: score.volumes.melody },
    ...score.extraMelodies.map((m) => ({
      id: m.id,
      instrument: m.instrument,
      vol: score.volumes.rows[m.id] ?? 0.8,
    })),
  ]

  return (
    <div className="tbx-stack">
      <section className="tbx-sec" aria-label="Nhịp và giọng">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Nhịp</span>
        </div>
        <div className="tbx-seg" role="radiogroup" aria-label="Nhịp">
          {TIME_SIGS.map((sig) => (
            <button
              key={sig}
              type="button"
              role="radio"
              aria-checked={score.timeSig === sig}
              className="tbx-seg-btn"
              onClick={() => apply(setTimeSig(getEditor().score, sig))}
            >
              {sig}
            </button>
          ))}
        </div>

        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Giọng</span>
        </div>
        <div className="tbx-seg tbx-seg-4" role="radiogroup" aria-label="Giọng">
          {KEYS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={score.key === k.id}
              aria-label={k.label}
              className="tbx-seg-btn"
              onClick={() => commit(setKey(getEditor().score, k.id))}
            >
              <span>{k.short}</span>
              {k.acc && <span className="tbx-acc">{k.acc}</span>}
            </button>
          ))}
        </div>
      </section>

      <section className="tbx-sec" aria-label="Số ô nhịp">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Số ô nhịp</span>
        </div>
        <div className="tbx-stepper-row">
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Bớt 1 ô nhịp"
            disabled={normalBars <= 4}
            onClick={handleRemoveBar}
          >
            −
          </button>
          <span className="tbx-step-val" aria-live="polite">
            {normalBars} ô
          </span>
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Thêm 1 ô nhịp"
            disabled={normalBars >= MAX_SCORE_BARS}
            onClick={() => handleAddBars(1)}
          >
            +
          </button>
          <button
            type="button"
            className="tbx-step-btn tbx-step-plus4"
            aria-label="Thêm 4 ô nhịp"
            disabled={normalBars >= MAX_SCORE_BARS}
            onClick={() => handleAddBars(4)}
          >
            +4
          </button>
        </div>

        <button
          type="button"
          className="tbx-switch-row"
          role="switch"
          aria-checked={pickup}
          onClick={() => apply(setPickup(getEditor().score, pickup ? 0 : 4))}
        >
          <span>Ô lấy đà</span>
          <span className="tbx-switch-pill" data-on={pickup ? 'true' : 'false'} />
        </button>
      </section>

      <section className="tbx-sec" aria-label="Tính chất">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Tính chất</span>
        </div>
        <div className="tbx-word-chips">
          {TEMPO_WORDS.map((w) => {
            const on = score.tempoWord === w
            return (
              <button
                key={w}
                type="button"
                className="tbx-word-chip"
                aria-pressed={on}
                onClick={() => commit(setTempoWord(getEditor().score, on ? undefined : w))}
              >
                {w}
              </button>
            )
          })}
        </div>
      </section>

      <section className="tbx-sec" aria-label="Âm lượng các nhạc cụ">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Âm lượng</span>
        </div>
        <div className="tbx-mixer-list">
          {allMelodies.map((track) => {
            const meta = melodyMeta(track.instrument)
            const isMuted = !!muted[track.id]
            return (
              <div key={track.id} className="tbx-vol-row">
                <button
                  type="button"
                  className="tbx-mini-btn"
                  aria-label={
                    isMuted ? `Bật tiếng ${meta.shortName}` : `Tắt tiếng ${meta.shortName}`
                  }
                  aria-pressed={isMuted}
                  onClick={() => handleMute(track.id)}
                >
                  <InstrumentArt id={track.instrument} size={20} />
                  {isMuted && <span className="tbx-mute-slash" aria-hidden="true" />}
                </button>
                <span className="tbx-vol-label">{meta.shortName}</span>
                <input
                  type="range"
                  className="tbx-slider"
                  aria-label={`Âm lượng ${meta.shortName}`}
                  min={0}
                  max={100}
                  value={Math.round(track.vol * 100)}
                  onChange={(e) => handleVolume(track.id, Number(e.target.value) / 100)}
                />
              </div>
            )
          })}

          {score.rhythm.map((row) => {
            const meta = percMeta(row.instrument)
            const isMuted = !!muted[row.id]
            const vol = score.volumes.rows[row.id] ?? 0.8
            return (
              <div key={row.id} className="tbx-vol-row">
                <button
                  type="button"
                  className="tbx-mini-btn"
                  aria-label={
                    isMuted ? `Bật tiếng ${meta.shortName}` : `Tắt tiếng ${meta.shortName}`
                  }
                  aria-pressed={isMuted}
                  onClick={() => handleMute(row.id)}
                >
                  <InstrumentArt id={row.instrument} size={20} />
                  {isMuted && <span className="tbx-mute-slash" aria-hidden="true" />}
                </button>
                <span className="tbx-vol-label">{meta.shortName}</span>
                <input
                  type="range"
                  className="tbx-slider"
                  aria-label={`Âm lượng ${meta.shortName}`}
                  min={0}
                  max={100}
                  value={Math.round(vol * 100)}
                  onChange={(e) => handleVolume(row.id, Number(e.target.value) / 100)}
                />
              </div>
            )
          })}
        </div>
      </section>

      <section className="tbx-sec" aria-label="Dịch giọng và nhịp máy">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Dịch giọng (bán âm)</span>
        </div>
        <div className="tbx-stepper-row">
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Hạ giọng"
            disabled={score.transpose <= MIN_TRANSPOSE}
            onClick={() => commit(setTranspose(getEditor().score, score.transpose - 1))}
          >
            −
          </button>
          <span className="tbx-step-val">
            {score.transpose > 0 ? `+${score.transpose}` : score.transpose}
          </span>
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Nâng giọng"
            disabled={score.transpose >= MAX_TRANSPOSE}
            onClick={() => commit(setTranspose(getEditor().score, score.transpose + 1))}
          >
            +
          </button>
        </div>

        <button
          type="button"
          className="tbx-switch-row"
          role="switch"
          aria-checked={prefs.metronome}
          onClick={() => setPrefs({ metronome: !prefs.metronome })}
        >
          <span>Gõ nhịp máy</span>
          <span className="tbx-switch-pill" data-on={prefs.metronome ? 'true' : 'false'} />
        </button>

        <button
          type="button"
          className="tbx-switch-row"
          role="switch"
          aria-checked={prefs.countIn}
          onClick={() => setPrefs({ countIn: !prefs.countIn })}
        >
          <span>Đếm 1·2 trước khi phát</span>
          <span className="tbx-switch-pill" data-on={prefs.countIn ? 'true' : 'false'} />
        </button>
      </section>
    </div>
  )
}
