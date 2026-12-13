import {
  type KeySig,
  MAX_EXTRA_MELODIES,
  MAX_RHYTHM_ROWS,
  type MelodyInstrument,
  type PercId,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addMelodyTrack,
  barCount,
  removeMelodyTrack,
  setKey,
  setMelodyTrackInstrument,
  setTimeSig,
  setVolume,
} from '@vonhac/core'
import { useEffect, useRef, useState } from 'react'
import {
  apply,
  commit,
  getEditor,
  setActiveMelody,
  setFocusMode,
  setMuted,
  setMutedMap,
  showStaff,
  useEditor,
} from '@/entities/score'
import { setLiveTrack } from '@/features/playback'
import { addRow, removeRow, setInstrument } from '@/features/rhythm-edit'
import { audio } from '@/shared/audio'
import {
  KEY_LABELS,
  MELODY_INSTRUMENTS,
  melodyMeta,
  PERC_INSTRUMENTS,
  percMeta,
} from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Icon, InstrumentArt } from '@/shared/ui'
import type { ZoomPreset } from './fit'

const TIME_SIGS: ScoreTimeSig[] = ['2/4', '3/4', '4/4']
const KEYS: { id: KeySig; short: string; label: string }[] = [
  { id: 'C', short: 'Đô', label: 'Đô trưởng' },
  { id: 'G', short: 'Son', label: 'Son trưởng' },
  { id: 'F', short: 'Pha', label: 'Pha trưởng' },
  { id: 'D', short: 'Rê', label: 'Rê trưởng' },
]
const ZOOMS: { id: ZoomPreset; label: string }[] = [
  { id: 'fit', label: 'Toàn bài' },
  { id: 'medium', label: 'Vừa' },
  { id: 'large', label: 'To' },
]

/**
 * Ultra-quiet Notebook Paper Header (per #24 & #26):
 * Left: whisper-quiet `2/4 · Đô trưởng ▾` chip opening a compact settings popover.
 * Right: ONE warm `+ Thêm nhạc cụ` pill (+ subtle `Tập trung`/`Cả ban nhạc` chip ONLY when multi-melody).
 */
export function PaperHeader({
  zoom,
  onZoom,
}: {
  zoom: ZoomPreset
  onZoom: (z: ZoomPreset) => void
}) {
  const score = useEditor((s) => s.score)
  const focusMode = useEditor((s) => s.focusMode)
  const prefs = usePrefs()
  const [metaOpen, setMetaOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!metaOpen && !addOpen) return
    const close = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setMetaOpen(false)
        setAddOpen(false)
      }
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMetaOpen(false)
        setAddOpen(false)
      }
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc)
    }
  }, [metaOpen, addOpen])

  const totalMelodies = 1 + score.extraMelodies.length
  const maxMelodies = 1 + MAX_EXTRA_MELODIES
  const canAddMelody = score.extraMelodies.length < MAX_EXTRA_MELODIES
  const canAddPerc = score.rhythm.length < MAX_RHYTHM_ROWS
  const bars = barCount(score)

  const handleAddMelody = (instrument: MelodyInstrument) => {
    void audio.unlock()
    audio.noteWith(instrument, 72, audio.now() + 0.01, 0.5)
    const beforeIds = new Set(getEditor().score.extraMelodies.map((m) => m.id))
    const res = addMelodyTrack(getEditor().score, instrument)
    if (apply(res) && res.ok) {
      showStaff()
      const added = res.score.extraMelodies.find((m) => !beforeIds.has(m.id))
      if (added) setActiveMelody(added.id)
      showToast(`Đã thêm ${melodyMeta(instrument).shortName} vào ban nhạc!`, 1800)
      setAddOpen(false)
    }
  }

  const handleAddPerc = (instrument: PercId) => {
    if (addRow(instrument)) {
      showToast(`Đã thêm ${percMeta(instrument).shortName}!`, 1800)
      setAddOpen(false)
    }
  }

  return (
    <div ref={wrapRef} className="sv-util-bar">
      <div className="sv-util-left">
        <button
          type="button"
          className="sv-meta-chip"
          aria-expanded={metaOpen}
          onClick={() => {
            setAddOpen(false)
            setMetaOpen((o) => !o)
          }}
        >
          <span>
            {score.timeSig} · {KEY_LABELS[score.key]} · {bars} ô
          </span>
          <span className="sv-meta-caret" aria-hidden="true">
            ▾
          </span>
        </button>

        {metaOpen && (
          <div className="sv-popover sv-meta-pop" role="dialog" aria-label="Cài đặt trang nhạc">
            <div className="sv-pop-sec">
              <span className="sv-pop-label">Nhịp</span>
              <div className="sv-pop-seg" role="radiogroup" aria-label="Nhịp">
                {TIME_SIGS.map((sig) => (
                  <button
                    key={sig}
                    type="button"
                    role="radio"
                    aria-checked={score.timeSig === sig}
                    className="sv-pop-btn"
                    onClick={() => apply(setTimeSig(getEditor().score, sig))}
                  >
                    {sig}
                  </button>
                ))}
              </div>
            </div>

            <div className="sv-pop-sec">
              <span className="sv-pop-label">Giọng</span>
              <div className="sv-pop-seg sv-pop-seg-4" role="radiogroup" aria-label="Giọng">
                {KEYS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    role="radio"
                    aria-checked={score.key === k.id}
                    aria-label={k.label}
                    className="sv-pop-btn"
                    onClick={() => commit(setKey(getEditor().score, k.id))}
                  >
                    {k.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="sv-pop-sec">
              <span className="sv-pop-label">Cỡ khuông nhạc</span>
              <div className="sv-pop-seg" role="radiogroup" aria-label="Cỡ khuông nhạc">
                {ZOOMS.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    role="radio"
                    aria-checked={zoom === z.id}
                    className="sv-pop-btn"
                    onClick={() => onZoom(z.id)}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="sv-pop-toggle"
              role="switch"
              aria-checked={prefs.metronome}
              onClick={() => setPrefs({ metronome: !prefs.metronome })}
            >
              <span>Gõ nhịp máy</span>
              <span className="sv-pop-switch" data-on={prefs.metronome ? 'true' : 'false'} />
            </button>
          </div>
        )}
      </div>

      <div className="sv-util-right">
        {score.extraMelodies.length > 0 && (
          <button
            type="button"
            className="sv-focus-chip"
            aria-pressed={focusMode}
            onClick={() => setFocusMode(!focusMode)}
          >
            {focusMode ? 'Cả ban nhạc' : 'Tập trung'}
          </button>
        )}

        <button
          type="button"
          className="sv-add-band-btn"
          aria-expanded={addOpen}
          onClick={() => {
            setMetaOpen(false)
            setAddOpen((o) => !o)
          }}
        >
          <Icon name="them" size={16} />
          <span>Thêm nhạc cụ</span>
        </button>

        {addOpen && (
          <div
            className="sv-popover sv-add-pop"
            role="dialog"
            aria-label="Thêm nhạc cụ vào ban nhạc"
          >
            <div className="sv-pop-sec">
              <div className="sv-pop-head">
                <span className="sv-pop-label">Nhạc cụ giai điệu</span>
                <span className="sv-pop-count">
                  {totalMelodies}/{maxMelodies}
                </span>
              </div>
              <div className="sv-inst-grid sv-inst-grid-4">
                {MELODY_INSTRUMENTS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="sv-inst-card"
                    disabled={!canAddMelody}
                    title={canAddMelody ? `Thêm ${m.name}` : 'Tối đa 3 giai điệu'}
                    onClick={() => handleAddMelody(m.id)}
                  >
                    <InstrumentArt id={m.id} size={32} />
                    <span>{m.shortName}</span>
                  </button>
                ))}
              </div>
              {!canAddMelody && <span className="sv-pop-hint">Tối đa 3 giai điệu</span>}
            </div>

            <div className="sv-pop-sec">
              <div className="sv-pop-head">
                <span className="sv-pop-label">Nhạc cụ gõ</span>
                <span className="sv-pop-count">
                  {score.rhythm.length}/{MAX_RHYTHM_ROWS}
                </span>
              </div>
              <div className="sv-inst-grid sv-inst-grid-4">
                {PERC_INSTRUMENTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="sv-inst-card"
                    disabled={!canAddPerc}
                    title={canAddPerc ? `Thêm ${p.name}` : 'Tối đa 3 nhạc cụ gõ'}
                    onClick={() => handleAddPerc(p.id)}
                  >
                    <InstrumentArt id={p.id} size={30} />
                    <span>{p.shortName}</span>
                  </button>
                ))}
              </div>
              {!canAddPerc && <span className="sv-pop-hint">Tối đa 3 nhạc cụ gõ</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export interface LaneBadgeItem {
  id: string
  kind: 'melody' | 'rhythm'
  instrument: MelodyInstrument | PercId
  topPx: number
  isPrimary: boolean
}

/**
 * Quiet Left Lane Header Badges + Compact Lane Popover (Volume, Swap instrument,
 * "Chỉ nghe tiếng này", Remove) for every melodic & percussion lane on System 1.
 */
export function LaneBadgesOverlay({ items }: { items: readonly LaneBadgeItem[] }) {
  const score = useEditor((s) => s.score)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const muted = useEditor((s) => s.muted)
  const [openId, setOpenId] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!openId) return
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenId(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null)
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc)
    }
  }, [openId])

  const allTrackIds = [
    'melody',
    ...score.extraMelodies.map((m) => m.id),
    ...score.rhythm.map((r) => r.id),
  ]
  const totalLanes = allTrackIds.length

  const toggleMute = (id: string) => {
    const next = !muted[id]
    setMuted(id, next)
    setLiveTrack(id, { muted: next })
  }

  const isOnlyThis = (id: string) =>
    totalLanes >= 2 && !muted[id] && allTrackIds.every((other) => other === id || !!muted[other])

  const toggleOnlyThis = (id: string) => {
    const currently = isOnlyThis(id)
    const nextMap: Record<string, boolean> = {}
    for (const tid of allTrackIds) {
      const m = currently ? false : tid !== id
      nextMap[tid] = m
      setLiveTrack(tid, { muted: m })
    }
    setMutedMap(nextMap)
  }

  return (
    <div ref={rootRef} className="sv-lane-badges">
      {items.map((item) => {
        const isMel = item.kind === 'melody'
        const melInfo = isMel ? melodyMeta(item.instrument as MelodyInstrument) : null
        const percInfo = !isMel ? percMeta(item.instrument as PercId) : null
        const label = melInfo?.shortName ?? percInfo?.shortName ?? ''
        const isActive = isMel && activeMelodyId === item.id && score.extraMelodies.length > 0
        const isMuted = !!muted[item.id]
        const vol =
          item.id === 'melody' ? score.volumes.melody : (score.volumes.rows[item.id] ?? 0.8)
        const isOpen = openId === item.id

        return (
          <div key={item.id} className="sv-lane-badge-wrap" style={{ top: item.topPx }}>
            <div
              className="sv-lane-badge"
              data-track-badge={item.id}
              data-active={isActive ? 'true' : undefined}
              data-muted={isMuted ? 'true' : undefined}
            >
              {melInfo && (
                <span
                  className="sv-lane-accent"
                  style={{ backgroundColor: melInfo.accent }}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                className="sv-lane-main"
                aria-label={`${label} — tùy chọn nhạc cụ`}
                aria-expanded={isOpen}
                onClick={() => {
                  if (isMel) setActiveMelody(item.id)
                  setOpenId((cur) => (cur === item.id ? null : item.id))
                }}
              >
                <InstrumentArt id={item.instrument} size={26} />
                <span className="sv-lane-name">{label}</span>
              </button>
              <button
                type="button"
                className="sv-lane-mute"
                aria-label={isMuted ? `Bật tiếng ${label}` : `Tắt tiếng ${label}`}
                aria-pressed={isMuted}
                onClick={() => toggleMute(item.id)}
              >
                <Icon name="am-luong" size={16} />
                {isMuted && <span className="sv-mute-slash" aria-hidden="true" />}
              </button>
            </div>

            {isOpen && (
              <div className="sv-popover sv-lane-pop" role="dialog" aria-label={`Cài đặt ${label}`}>
                <div className="sv-pop-sec">
                  <span className="sv-pop-label">Độ to</span>
                  <input
                    type="range"
                    className="sv-lane-slider"
                    aria-label={`Độ to ${label}`}
                    min={0}
                    max={100}
                    value={Math.round(vol * 100)}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100
                      commit(setVolume(getEditor().score, item.id, v), { history: false })
                      setLiveTrack(item.id, { volume: v })
                    }}
                  />
                </div>

                <div className="sv-pop-sec">
                  <span className="sv-pop-label">Đổi nhạc cụ</span>
                  <div className="sv-inst-grid sv-inst-grid-2">
                    {isMel
                      ? MELODY_INSTRUMENTS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className="sv-inst-mini"
                            aria-pressed={item.instrument === m.id}
                            onClick={() => {
                              void audio.unlock()
                              audio.noteWith(m.id, 72, audio.now() + 0.01, 0.45)
                              if (
                                apply(setMelodyTrackInstrument(getEditor().score, item.id, m.id))
                              ) {
                                setLiveTrack(item.id, { instrument: m.id })
                              }
                            }}
                          >
                            <InstrumentArt id={m.id} size={22} />
                            <span>{m.shortName}</span>
                          </button>
                        ))
                      : PERC_INSTRUMENTS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="sv-inst-mini"
                            aria-pressed={item.instrument === p.id}
                            onClick={() => setInstrument(item.id, p.id)}
                          >
                            <InstrumentArt id={p.id} size={22} />
                            <span>{p.shortName}</span>
                          </button>
                        ))}
                  </div>
                </div>

                {totalLanes >= 2 && (
                  <button
                    type="button"
                    className="sv-pop-toggle"
                    aria-pressed={isOnlyThis(item.id)}
                    onClick={() => toggleOnlyThis(item.id)}
                  >
                    <span>Chỉ nghe tiếng này</span>
                    <span
                      className="sv-pop-switch"
                      data-on={isOnlyThis(item.id) ? 'true' : 'false'}
                    />
                  </button>
                )}

                {!item.isPrimary && (
                  <button
                    type="button"
                    className="sv-lane-remove"
                    onClick={() => {
                      if (isMel) apply(removeMelodyTrack(getEditor().score, item.id))
                      else removeRow(item.id)
                      setOpenId(null)
                    }}
                  >
                    <Icon name="xoa" size={16} />
                    <span>Bỏ nhạc cụ này</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
