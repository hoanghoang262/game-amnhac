import {
  MAX_EXTRA_MELODIES,
  MAX_RHYTHM_ROWS,
  type MelodyInstrument,
  type PercId,
} from '@vonhac/contracts'
import {
  addMelodyTrack,
  removeMelodyTrack,
  rowHasSyllables,
  setMelodyTrackInstrument,
  setVolume,
} from '@vonhac/core'
import { useState } from 'react'
import {
  apply,
  commit,
  getEditor,
  setActiveMelody,
  setMuted,
  showStaff,
  useEditor,
} from '@/entities/score'
import { setLiveTrack } from '@/features/playback'
import { addRow, removeRow, toggleSyllables } from '@/features/rhythm-edit'
import { audio } from '@/shared/audio'
import { MELODY_INSTRUMENTS, melodyMeta, PERC_INSTRUMENTS, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { Icon, InstrumentArt } from '@/shared/ui'

/**
 * Tab 2 ("Ban nhạc"): focused simultaneous instrument management ONLY.
 * Active ensemble tracks (with inline volume slider, 1-tap mute, instrument swap, delete)
 * followed immediately by the 2-group visual `+ Thêm nhạc cụ` grid (1 click adds immediately!).
 */
export function BandTab() {
  const score = useEditor((s) => s.score)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const muted = useEditor((s) => s.muted)
  const [swapTarget, setSwapTarget] = useState<string | null>(null)

  const totalMelodies = 1 + score.extraMelodies.length
  const maxMelodies = 1 + MAX_EXTRA_MELODIES
  const canAddMelody = score.extraMelodies.length < MAX_EXTRA_MELODIES
  const canAddPerc = score.rhythm.length < MAX_RHYTHM_ROWS

  const handleToggleMute = (trackId: string) => {
    const next = !muted[trackId]
    setMuted(trackId, next)
    setLiveTrack(trackId, { muted: next })
  }

  const handleVolume = (trackId: 'melody' | string, value: number) => {
    commit(setVolume(getEditor().score, trackId, value), { history: false })
    setLiveTrack(trackId, { volume: value })
  }

  const handleAddMelody = (instrument: MelodyInstrument) => {
    void audio.unlock()
    audio.noteWith(instrument, 72, audio.now() + 0.01, 0.5)
    const beforeIds = new Set(getEditor().score.extraMelodies.map((m) => m.id))
    const res = addMelodyTrack(getEditor().score, instrument)
    if (apply(res) && res.ok) {
      showStaff()
      const added = res.score.extraMelodies.find((m) => !beforeIds.has(m.id))
      if (added) setActiveMelody(added.id)
      showToast(`Đã thêm ${melodyMeta(instrument).shortName}!`, 1800)
    }
  }

  const handleSwapMelody = (trackId: string, instrument: MelodyInstrument) => {
    void audio.unlock()
    audio.noteWith(instrument, 72, audio.now() + 0.01, 0.5)
    if (apply(setMelodyTrackInstrument(getEditor().score, trackId, instrument))) {
      setLiveTrack(trackId, { instrument })
      setSwapTarget(null)
    }
  }

  const handleRemoveMelody = (trackId: string) => {
    if (apply(removeMelodyTrack(getEditor().score, trackId))) {
      setSwapTarget(null)
    }
  }

  const handleAddPerc = (instrument: PercId) => {
    if (addRow(instrument)) {
      showToast(`Đã thêm ${percMeta(instrument).shortName}!`, 1800)
    }
  }

  const allMelodies = [
    {
      id: 'melody',
      instrument: score.melody.instrument,
      vol: score.volumes.melody,
      isPrimary: true,
    },
    ...score.extraMelodies.map((m) => ({
      id: m.id,
      instrument: m.instrument,
      vol: score.volumes.rows[m.id] ?? 0.8,
      isPrimary: false,
    })),
  ]

  return (
    <div className="tbx-stack">
      <section className="tbx-sec" aria-label="Ban nhạc đang chơi">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Đang chơi ({totalMelodies + score.rhythm.length})</span>
        </div>
        <div className="tbx-band-list">
          {allMelodies.map((track) => {
            const meta = melodyMeta(track.instrument)
            const isActive = activeMelodyId === track.id
            const isMuted = !!muted[track.id]
            return (
              <div
                key={track.id}
                className="tbx-band-card"
                data-active={isActive && score.extraMelodies.length > 0 ? 'true' : undefined}
                data-muted={isMuted ? 'true' : undefined}
              >
                <div className="tbx-band-top">
                  <span
                    className="tbx-band-accent"
                    style={{ backgroundColor: meta.accent }}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    className="tbx-band-main"
                    onClick={() => {
                      setActiveMelody(track.id)
                      setSwapTarget((cur) => (cur === track.id ? null : track.id))
                    }}
                    aria-pressed={isActive}
                  >
                    <InstrumentArt id={track.instrument} size={26} />
                    <span className="tbx-band-name">{meta.shortName}</span>
                  </button>
                  <button
                    type="button"
                    className="tbx-mini-btn"
                    aria-label={
                      isMuted ? `Bật tiếng ${meta.shortName}` : `Tắt tiếng ${meta.shortName}`
                    }
                    aria-pressed={isMuted}
                    onClick={() => handleToggleMute(track.id)}
                  >
                    <Icon name="am-luong" size={18} />
                    {isMuted && <span className="tbx-mute-slash" aria-hidden="true" />}
                  </button>
                  {!track.isPrimary && (
                    <button
                      type="button"
                      className="tbx-mini-btn tbx-mini-danger"
                      aria-label={`Bỏ ${meta.shortName}`}
                      onClick={() => handleRemoveMelody(track.id)}
                    >
                      <Icon name="xoa" size={16} />
                    </button>
                  )}
                </div>
                <div className="tbx-band-vol">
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
              </div>
            )
          })}

          {swapTarget && (
            <div className="tbx-swap-box" role="radiogroup" aria-label="Đổi tiếng giai điệu">
              {MELODY_INSTRUMENTS.map((m) => {
                const currentInst =
                  swapTarget === 'melody'
                    ? score.melody.instrument
                    : score.extraMelodies.find((x) => x.id === swapTarget)?.instrument
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={currentInst === m.id}
                    className="tbx-swap-chip"
                    onClick={() => handleSwapMelody(swapTarget, m.id)}
                  >
                    <InstrumentArt id={m.id} size={22} />
                    <span>{m.shortName}</span>
                  </button>
                )
              })}
            </div>
          )}

          {score.rhythm.map((row) => {
            const meta = percMeta(row.instrument)
            const isMuted = !!muted[row.id]
            const hasSyl = rowHasSyllables(score, row.id)
            const vol = score.volumes.rows[row.id] ?? 0.8
            return (
              <div
                key={row.id}
                className="tbx-band-card tbx-band-perc"
                data-muted={isMuted ? 'true' : undefined}
              >
                <div className="tbx-band-top">
                  <div className="tbx-band-main tbx-band-static">
                    <InstrumentArt id={row.instrument} size={26} />
                    <span className="tbx-band-name">{meta.shortName}</span>
                  </div>
                  <button
                    type="button"
                    className="tbx-tati-btn"
                    aria-pressed={hasSyl}
                    aria-label="ta ti"
                    title="Hiện / ẩn tiếng đọc ta ti"
                    onClick={() => toggleSyllables(row.id)}
                  >
                    ta ti
                  </button>
                  <button
                    type="button"
                    className="tbx-mini-btn"
                    aria-label={
                      isMuted ? `Bật tiếng ${meta.shortName}` : `Tắt tiếng ${meta.shortName}`
                    }
                    aria-pressed={isMuted}
                    onClick={() => handleToggleMute(row.id)}
                  >
                    <Icon name="am-luong" size={18} />
                    {isMuted && <span className="tbx-mute-slash" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className="tbx-mini-btn tbx-mini-danger"
                    aria-label={`Bỏ hàng ${meta.name}`}
                    onClick={() => removeRow(row.id)}
                  >
                    <Icon name="xoa" size={16} />
                  </button>
                </div>
                <div className="tbx-band-vol">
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
              </div>
            )
          })}
        </div>
      </section>

      <div className="tbx-divider" aria-hidden="true" />

      <section className="tbx-sec" aria-label="Thêm nhạc cụ vào ban nhạc">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">+ Thêm nhạc cụ</span>
        </div>

        <div className="tbx-picker-group">
          <div className="tbx-picker-head">
            <span>Giai điệu</span>
            <span className="tbx-picker-count">
              {totalMelodies}/{maxMelodies}
            </span>
          </div>
          <div className="tbx-picker-grid">
            {MELODY_INSTRUMENTS.map((m) => (
              <button
                key={m.id}
                type="button"
                className="tbx-picker-card"
                disabled={!canAddMelody}
                title={canAddMelody ? `Thêm ${m.name}` : 'Tối đa 3 giai điệu'}
                onClick={() => handleAddMelody(m.id)}
              >
                <InstrumentArt id={m.id} size={28} />
                <span>{m.shortName}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="tbx-picker-group">
          <div className="tbx-picker-head">
            <span>Bộ gõ</span>
            <span className="tbx-picker-count">
              {score.rhythm.length}/{MAX_RHYTHM_ROWS}
            </span>
          </div>
          <div className="tbx-picker-grid">
            {PERC_INSTRUMENTS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="tbx-picker-card"
                disabled={!canAddPerc}
                title={canAddPerc ? `Thêm ${p.name}` : 'Tối đa 3 nhạc cụ gõ'}
                onClick={() => handleAddPerc(p.id)}
              >
                <InstrumentArt id={p.id} size={28} />
                <span>{p.shortName}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
