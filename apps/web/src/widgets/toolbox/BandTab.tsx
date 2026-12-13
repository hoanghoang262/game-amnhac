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
  setMutedMap,
  showStaff,
  useEditor,
} from '@/entities/score'
import { setLiveTrack } from '@/features/playback'
import { addRow, removeRow, setInstrument, toggleSyllables } from '@/features/rhythm-edit'
import { audio } from '@/shared/audio'
import { MELODY_INSTRUMENTS, melodyMeta, PERC_INSTRUMENTS, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { Icon, InstrumentArt } from '@/shared/ui'

/**
 * Tab 1 ("Ban nhạc"): THE ONLY home for ensemble management (1 feature = 1 home!).
 * Uses a clean 2-pill sub-switch so all controls fit cleanly inside 640px height:
 * - `Đang chơi (N)`: active tracks list (InstrumentArt, volume slider, 1-tap Mute, Swap timbre,
 *   Solo `Chỉ nghe`, `ta ti` for percussion, Remove).
 * - `+ Thêm`: direct 2-group illustrated grid (4 Melody instruments · 7 Percussion instruments).
 */
export function BandTab() {
  const score = useEditor((s) => s.score)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const muted = useEditor((s) => s.muted)
  const [subTab, setSubTab] = useState<'active' | 'add'>('active')
  const [swapTarget, setSwapTarget] = useState<{ id: string; kind: 'melody' | 'rhythm' } | null>(
    null,
  )

  const totalMelodies = 1 + score.extraMelodies.length
  const maxMelodies = 1 + MAX_EXTRA_MELODIES
  const canAddMelody = score.extraMelodies.length < MAX_EXTRA_MELODIES
  const canAddPerc = score.rhythm.length < MAX_RHYTHM_ROWS

  const allTrackIds = [
    'melody',
    ...score.extraMelodies.map((m) => m.id),
    ...score.rhythm.map((r) => r.id),
  ]
  const totalTracks = allTrackIds.length

  const handleToggleMute = (trackId: string) => {
    const next = !muted[trackId]
    setMuted(trackId, next)
    setLiveTrack(trackId, { muted: next })
  }

  const isSolo = (trackId: string) =>
    totalTracks >= 2 &&
    !muted[trackId] &&
    allTrackIds.every((other) => other === trackId || !!muted[other])

  const handleToggleSolo = (trackId: string) => {
    const currently = isSolo(trackId)
    const nextMap: Record<string, boolean> = {}
    for (const tid of allTrackIds) {
      const m = currently ? false : tid !== trackId
      nextMap[tid] = m
      setLiveTrack(tid, { muted: m })
    }
    setMutedMap(nextMap)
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

  const handleSwapPerc = (rowId: string, instrument: PercId) => {
    setInstrument(rowId, instrument)
    setSwapTarget(null)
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
      <div className="tbx-subtabs" role="tablist" aria-label="Quản lý ban nhạc">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'active'}
          className="tbx-subtab"
          onClick={() => setSubTab('active')}
        >
          Đang chơi ({totalTracks})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'add'}
          className="tbx-subtab"
          onClick={() => setSubTab('add')}
        >
          + Thêm
        </button>
      </div>

      {subTab === 'active' ? (
        <section className="tbx-sec" aria-label="Ban nhạc đang chơi">
          <div className="tbx-band-list">
            {allMelodies.map((track) => {
              const meta = melodyMeta(track.instrument)
              const isActive = activeMelodyId === track.id
              const isMuted = !!muted[track.id]
              const soloOn = isSolo(track.id)
              const swapping = swapTarget?.id === track.id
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
                        setSwapTarget((cur) =>
                          cur?.id === track.id ? null : { id: track.id, kind: 'melody' },
                        )
                      }}
                      aria-pressed={isActive}
                      title="Bấm để chọn làn viết hoặc đổi nhạc cụ"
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
                    {totalTracks >= 2 && (
                      <button
                        type="button"
                        className="tbx-solo-btn"
                        aria-pressed={soloOn}
                        aria-label={`Chỉ nghe ${meta.shortName}`}
                        title="Chỉ nghe nhạc cụ này"
                        onClick={() => handleToggleSolo(track.id)}
                      >
                        Chỉ nghe
                      </button>
                    )}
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
                  {swapping && (
                    <div
                      className="tbx-swap-box"
                      role="radiogroup"
                      aria-label="Đổi tiếng giai điệu"
                    >
                      {MELODY_INSTRUMENTS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={track.instrument === m.id}
                          className="tbx-swap-chip"
                          onClick={() => handleSwapMelody(track.id, m.id)}
                        >
                          <InstrumentArt id={m.id} size={22} />
                          <span>{m.shortName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}

            {score.rhythm.map((row) => {
              const meta = percMeta(row.instrument)
              const isMuted = !!muted[row.id]
              const soloOn = isSolo(row.id)
              const hasSyl = rowHasSyllables(score, row.id)
              const vol = score.volumes.rows[row.id] ?? 0.8
              const swapping = swapTarget?.id === row.id
              return (
                <div
                  key={row.id}
                  className="tbx-band-card tbx-band-perc"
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
                      title="Bấm để đổi nhạc cụ gõ"
                      onClick={() =>
                        setSwapTarget((cur) =>
                          cur?.id === row.id ? null : { id: row.id, kind: 'rhythm' },
                        )
                      }
                    >
                      <InstrumentArt id={row.instrument} size={26} />
                      <span className="tbx-band-name">{meta.shortName}</span>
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
                    {totalTracks >= 2 && (
                      <button
                        type="button"
                        className="tbx-solo-btn"
                        aria-pressed={soloOn}
                        aria-label={`Chỉ nghe ${meta.shortName}`}
                        title="Chỉ nghe nhạc cụ này"
                        onClick={() => handleToggleSolo(row.id)}
                      >
                        Chỉ nghe
                      </button>
                    )}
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
                  {swapping && (
                    <div className="tbx-swap-box" role="radiogroup" aria-label="Đổi nhạc cụ gõ">
                      {PERC_INSTRUMENTS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          role="radio"
                          aria-checked={row.instrument === p.id}
                          className="tbx-swap-chip"
                          onClick={() => handleSwapPerc(row.id, p.id)}
                        >
                          <InstrumentArt id={p.id} size={20} />
                          <span>{p.shortName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      ) : (
        <section className="tbx-sec" aria-label="Thêm nhạc cụ vào ban nhạc">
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
                  <InstrumentArt id={m.id} size={30} />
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
      )}
    </div>
  )
}
