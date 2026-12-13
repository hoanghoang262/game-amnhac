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
} from '@vonhac/core'
import { useState } from 'react'
import { apply, getEditor, setActiveMelody, setMuted, showStaff, useEditor } from '@/entities/score'
import { BeatPresetList, MotifList } from '@/features/creative-blocks'
import { setLiveTrack } from '@/features/playback'
import { addRow, removeRow, toggleSyllables } from '@/features/rhythm-edit'
import { audio } from '@/shared/audio'
import { MELODY_INSTRUMENTS, melodyMeta, PERC_INSTRUMENTS, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { Icon, InstrumentArt } from '@/shared/ui'

/** Tab 2 ("Ban nhạc"): active instruments list + 2-group picker + sub-toggle Mẫu nhịp | Câu nhạc. */
export function BandTab() {
  const score = useEditor((s) => s.score)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const muted = useEditor((s) => s.muted)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [swapTarget, setSwapTarget] = useState<string | null>(null)
  const [subTab, setSubTab] = useState<'beats' | 'motifs'>('beats')

  const totalMelodies = 1 + score.extraMelodies.length
  const maxMelodies = 1 + MAX_EXTRA_MELODIES
  const canAddMelody = score.extraMelodies.length < MAX_EXTRA_MELODIES
  const canAddPerc = score.rhythm.length < MAX_RHYTHM_ROWS

  const handleToggleMute = (trackId: string) => {
    const next = !muted[trackId]
    setMuted(trackId, next)
    setLiveTrack(trackId, { muted: next })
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
      setPickerOpen(false)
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
      setPickerOpen(false)
    }
  }

  const allMelodies = [
    { id: 'melody', instrument: score.melody.instrument, isPrimary: true },
    ...score.extraMelodies.map((m) => ({ id: m.id, instrument: m.instrument, isPrimary: false })),
  ]

  return (
    <div className="tbx-stack">
      <section className="tbx-sec" aria-label="Ban nhạc của em">
        <div className="tbx-band-list">
          {allMelodies.map((track) => {
            const meta = melodyMeta(track.instrument)
            const isActive = activeMelodyId === track.id
            const isMuted = !!muted[track.id]
            return (
              <div
                key={track.id}
                className="tbx-band-row"
                data-active={isActive && score.extraMelodies.length > 0 ? 'true' : undefined}
                data-muted={isMuted ? 'true' : undefined}
              >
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
                  <InstrumentArt id={track.instrument} size={24} />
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
                  <Icon name="am-luong" size={17} />
                  {isMuted && <span className="tbx-mute-slash" aria-hidden="true" />}
                </button>
                {!track.isPrimary && (
                  <button
                    type="button"
                    className="tbx-mini-btn tbx-mini-danger"
                    aria-label={`Bỏ ${meta.shortName}`}
                    onClick={() => handleRemoveMelody(track.id)}
                  >
                    <Icon name="xoa" size={15} />
                  </button>
                )}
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
            return (
              <div
                key={row.id}
                className="tbx-band-row tbx-band-perc"
                data-muted={isMuted ? 'true' : undefined}
              >
                <div className="tbx-band-main tbx-band-static">
                  <InstrumentArt id={row.instrument} size={24} />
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
                  <Icon name="am-luong" size={17} />
                  {isMuted && <span className="tbx-mute-slash" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  className="tbx-mini-btn tbx-mini-danger"
                  aria-label={`Bỏ hàng ${meta.name}`}
                  onClick={() => removeRow(row.id)}
                >
                  <Icon name="xoa" size={15} />
                </button>
              </div>
            )
          })}
        </div>

        <button
          type="button"
          className="tbx-add-inst-btn"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((o) => !o)}
        >
          <Icon name="them" size={16} />
          <span>Thêm nhạc cụ</span>
        </button>

        {pickerOpen && (
          <div className="tbx-inst-picker">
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
                <span>Nhạc cụ gõ</span>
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
          </div>
        )}
      </section>

      <section className="tbx-sec" aria-label="Mẫu nhạc gợi ý">
        <div className="tbx-subtabs" role="tablist" aria-label="Chọn loại mẫu">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'beats'}
            className="tbx-subtab"
            onClick={() => setSubTab('beats')}
          >
            Mẫu nhịp
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'motifs'}
            className="tbx-subtab"
            onClick={() => setSubTab('motifs')}
          >
            Câu nhạc
          </button>
        </div>

        {subTab === 'beats' ? <BeatPresetList /> : <MotifList />}
      </section>
    </div>
  )
}
