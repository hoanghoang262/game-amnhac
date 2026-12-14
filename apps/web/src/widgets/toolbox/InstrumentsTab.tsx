import {
  MAX_EXTRA_MELODIES,
  MAX_RHYTHM_ROWS,
  type MelodyInstrument,
  type PercId,
} from '@vonhac/contracts'
import {
  addMelodyTrack,
  removeMelodyTrack,
  setLineInstrument,
  setMelodyTrackInstrument,
} from '@vonhac/core'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  apply,
  assembleAll,
  commit,
  getEditor,
  setActiveMelody,
  setMuted,
  showStaff,
  useEditor,
} from '@/entities/score'
import { setDecorTool } from '@/features/canvas-decor'
import { beginDockPress, type DragKind } from '@/features/place-note'
import { setLiveTrack } from '@/features/playback'
import { addRow, removeRow } from '@/features/rhythm-edit'
import { audio, previewPerc } from '@/shared/audio'
import { melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { Icon, InstrumentArt } from '@/shared/ui'

const MELODY_ITEMS: readonly { id: MelodyInstrument; label: string; ariaName: string }[] = [
  { id: 'piano', label: 'Piano', ariaName: 'Piano' },
  { id: 'xylophone', label: 'Mộc cầm', ariaName: 'Mộc cầm' },
  { id: 'sao', label: 'Sáo trúc', ariaName: 'Sáo' },
  { id: 'dan-bau', label: 'Đàn bầu', ariaName: 'Đàn bầu' },
]

const PERC_ITEMS: readonly { id: PercId; label: string; ariaName: string }[] = [
  { id: 'trong', label: 'Trống nhỏ', ariaName: 'Trống' },
  { id: 'thanh-phach', label: 'Thanh phách', ariaName: 'Phách' },
  { id: 'song-loan', label: 'Song loan', ariaName: 'Song loan' },
  { id: 'tambourine', label: 'Tem-bơ-rin', ariaName: 'Tem-bơ-rin' },
  { id: 'triangle', label: 'Trai-en-gô', ariaName: 'Trai-en-gô' },
  { id: 'maracas', label: 'Ma-ra-cát', ariaName: 'Ma-ra-cát' },
]

function makeInstGhost(btn: HTMLButtonElement, fallbackLabel: string): HTMLElement {
  const el = document.createElement('div')
  const visual = btn.querySelector('img, svg')
  if (visual) el.appendChild(visual.cloneNode(true))
  const span = document.createElement('span')
  span.textContent = fallbackLabel
  span.style.fontSize = '0.78rem'
  span.style.fontWeight = '800'
  el.appendChild(span)
  return el
}

function playPickupClick() {
  void audio.unlock()
  audio.noteWith('xylophone', 79, audio.now() + 0.005, 0.09)
}

/**
 * Option A Drawer 3 ("Nhạc cụ"): Dedicated instrument drawer for Giai điệu & Bộ gõ.
 * Drag any medallion directly onto a staff/percussion line to swap it, or drop below (or 1-tap)
 * to add a new parallel lane, plus a clean compact active-tracks list with quick mute & remove!
 */
export function InstrumentsTab() {
  const score = useEditor((s) => s.score)
  const assembly = useEditor((s) => s.assembly)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const muted = useEditor((s) => s.muted)

  const assignedLineInsts = (score.lineInstruments ?? []).filter(
    (inst): inst is MelodyInstrument => inst !== null,
  )
  const hasPrimaryAssigned =
    score.extraMelodies.length > 0 || !score.hideMelodyBadge || assignedLineInsts.length > 0

  const activeMelodyInsts = new Set<MelodyInstrument>([
    ...(hasPrimaryAssigned
      ? assignedLineInsts.length > 0
        ? assignedLineInsts
        : [score.melody.instrument]
      : []),
    ...score.extraMelodies.map((m) => m.instrument),
  ])
  const activePercInsts = new Set<PercId>(score.rhythm.map((r) => r.instrument))

  const allMelodies = [
    ...(hasPrimaryAssigned
      ? [
          {
            id: 'melody',
            instrument: assignedLineInsts[0] ?? score.melody.instrument,
            isPrimary: true,
          },
        ]
      : []),
    ...score.extraMelodies.map((m) => ({ id: m.id, instrument: m.instrument, isPrimary: false })),
  ]
  const totalTracks = allMelodies.length + score.rhythm.length

  const handleTapMelody = (instrument: MelodyInstrument) => {
    setDecorTool({ mode: 'off' })
    void audio.unlock()
    audio.noteWith(instrument, 72, audio.now() + 0.01, 0.45)
    const ed = getEditor()
    if (!ed.assembly.hasStaff) {
      const r = setLineInstrument(ed.score, 0, instrument)
      if (r.ok) commit(r.score)
      else apply(setMelodyTrackInstrument(ed.score, 'melody', instrument))
      setLiveTrack('melody', { instrument })
      assembleAll()
      showToast(`Bắt đầu với ${melodyMeta(instrument).shortName}!`, 1800)
      return
    }
    // Fresh unassigned reading sheet: attach to Câu 1 instead of duplicating Piano + Piano!
    const lineAssigned = Boolean(ed.score.lineInstruments?.some((x) => x !== null))
    if (ed.score.hideMelodyBadge && ed.score.extraMelodies.length === 0 && !lineAssigned) {
      const r = setLineInstrument(ed.score, 0, instrument)
      if (apply(r)) {
        setLiveTrack('melody', { instrument })
        showToast(`Đã gắn ${melodyMeta(instrument).shortName} cho Câu 1!`, 1800)
      }
      return
    }
    // Prevent duplicate identical melody tracks (e.g. Piano + Piano) on tap!
    if (ed.score.melody.instrument === instrument && !ed.score.hideMelodyBadge) {
      setActiveMelody('melody')
      showToast(`Đang chọn dòng ${melodyMeta(instrument).shortName}`, 1400)
      return
    }
    const existingExtra = ed.score.extraMelodies.find((m) => m.instrument === instrument)
    if (existingExtra) {
      setActiveMelody(existingExtra.id)
      showToast(`Đang chọn dòng ${melodyMeta(instrument).shortName}`, 1400)
      return
    }
    const beforeIds = new Set(ed.score.extraMelodies.map((m) => m.id))
    const res = addMelodyTrack(ed.score, instrument)
    if (res.ok) {
      apply(res)
      showStaff()
      const added = res.score.extraMelodies.find((m) => !beforeIds.has(m.id))
      if (added) setActiveMelody(added.id)
      showToast(`Đã thêm dòng ${melodyMeta(instrument).shortName}!`, 1800)
    } else if (apply(setMelodyTrackInstrument(ed.score, ed.activeMelodyId, instrument))) {
      setLiveTrack(ed.activeMelodyId, { instrument })
      showToast(`Đã đổi sang ${melodyMeta(instrument).shortName}!`, 1800)
    }
  }

  const handleTapPerc = (id: PercId) => {
    setDecorTool({ mode: 'off' })
    previewPerc(id, true)
    if (!getEditor().assembly.hasStaff) assembleAll()
    if (addRow(id)) {
      showToast(`Đã thêm dòng ${percMeta(id).shortName}!`, 1800)
    }
  }

  const handleToggleMute = (trackId: string) => {
    const next = !muted[trackId]
    setMuted(trackId, next)
    setLiveTrack(trackId, { muted: next })
  }

  const startPress = (
    e: ReactPointerEvent<HTMLButtonElement>,
    kind: DragKind,
    label: string,
    onTap: () => void,
  ) => {
    const btn = e.currentTarget
    beginDockPress(
      e.nativeEvent,
      kind,
      () => makeInstGhost(btn, label),
      onTap,
      () => {
        setDecorTool({ mode: 'off' })
        playPickupClick()
      },
    )
  }

  return (
    <div className="tbx-stack tbx-inst-stack">
      <p className="tbx-inst-hint">Kéo vào dòng nhạc để đổi, hoặc chạm để thêm dòng mới</p>

      {/* Giai điệu */}
      <section className="jigsaw-section" aria-label="Nhạc cụ giai điệu">
        <div className="tbx-sec-head-row">
          <span className="jigsaw-sec-label">GIAI ĐIỆU</span>
          <span className="tbx-sec-count">
            {allMelodies.length}/{1 + MAX_EXTRA_MELODIES}
          </span>
        </div>
        <div className="tbx-inst-card-grid">
          {MELODY_ITEMS.map((item) => {
            const present = assembly.hasStaff && activeMelodyInsts.has(item.id)
            return (
              <button
                key={item.id}
                type="button"
                className="jigsaw-medallion tbx-inst-medallion-card"
                data-inst-tone={item.id}
                data-present={present ? 'true' : undefined}
                aria-label={`Thêm ${item.ariaName}`}
                title={`Kéo vào dòng nhạc để đổi sang ${item.label}, hoặc bấm để thêm dòng mới`}
                onPointerDown={(e) =>
                  startPress(e, { kind: 'melody', instrument: item.id }, item.label, () =>
                    handleTapMelody(item.id),
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleTapMelody(item.id)
                  }
                }}
              >
                <span className="jigsaw-medallion-disc">
                  {present && <span className="jigsaw-present-dot" aria-hidden="true" />}
                  <InstrumentArt id={item.id} size={28} />
                </span>
                <span className="jigsaw-medallion-label">{item.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Bộ gõ */}
      <section className="jigsaw-section" aria-label="Nhạc cụ bộ gõ">
        <div className="tbx-sec-head-row">
          <span className="jigsaw-sec-label">BỘ GÕ</span>
          <span className="tbx-sec-count">
            {score.rhythm.length}/{MAX_RHYTHM_ROWS}
          </span>
        </div>
        <div className="tbx-inst-card-grid tbx-inst-card-grid-perc">
          {PERC_ITEMS.map((item) => {
            const present = activePercInsts.has(item.id)
            return (
              <button
                key={item.id}
                type="button"
                className="jigsaw-medallion tbx-inst-medallion-card"
                data-inst-tone="perc"
                data-perc-id={item.id}
                data-present={present ? 'true' : undefined}
                aria-label={`Thêm ${item.ariaName}`}
                title={`Kéo vào hàng bộ gõ để đổi sang ${item.label}, hoặc bấm để thêm hàng mới`}
                onPointerDown={(e) =>
                  startPress(e, { kind: 'perc', id: item.id }, item.label, () =>
                    handleTapPerc(item.id),
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleTapPerc(item.id)
                  }
                }}
              >
                <span className="jigsaw-medallion-disc">
                  {present && <span className="jigsaw-present-dot" aria-hidden="true" />}
                  <InstrumentArt id={item.id} size={26} />
                </span>
                <span className="jigsaw-medallion-label">{item.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Active Band List (quick mute & remove) */}
      {assembly.hasStaff && (
        <section className="jigsaw-section tbx-active-band-sec" aria-label="Đang chơi trên trang">
          <div className="tbx-sec-head-row">
            <span className="jigsaw-sec-label">ĐANG CHƠI ({totalTracks})</span>
          </div>
          <div className="tbx-active-band-list">
            {allMelodies.map((track) => {
              const meta = melodyMeta(track.instrument)
              const isActive = activeMelodyId === track.id && score.extraMelodies.length > 0
              const isMuted = !!muted[track.id]
              return (
                <div
                  key={track.id}
                  className="tbx-active-track-row"
                  data-active={isActive ? 'true' : undefined}
                  data-muted={isMuted ? 'true' : undefined}
                >
                  <button
                    type="button"
                    className="tbx-active-track-main"
                    onClick={() => setActiveMelody(track.id)}
                    title={`Chọn viết trên dòng ${meta.name}`}
                  >
                    <InstrumentArt id={track.instrument} size={20} />
                    <span className="tbx-active-track-name">{meta.shortName}</span>
                  </button>
                  <button
                    type="button"
                    className="tbx-track-icon-btn"
                    aria-label={
                      isMuted ? `Bật tiếng ${meta.shortName}` : `Tắt tiếng ${meta.shortName}`
                    }
                    aria-pressed={isMuted}
                    onClick={() => handleToggleMute(track.id)}
                  >
                    <Icon name="am-luong" size={15} />
                    {isMuted && <span className="tbx-track-mute-slash" aria-hidden="true" />}
                  </button>
                  {!track.isPrimary && (
                    <button
                      type="button"
                      className="tbx-track-icon-btn tbx-track-del-btn"
                      aria-label={`Bỏ ${meta.shortName}`}
                      onClick={() => apply(removeMelodyTrack(getEditor().score, track.id))}
                    >
                      <Icon name="xoa" size={14} />
                    </button>
                  )}
                </div>
              )
            })}

            {score.rhythm.map((row) => {
              const meta = percMeta(row.instrument)
              const isMuted = !!muted[row.id]
              return (
                <div
                  key={row.id}
                  className="tbx-active-track-row"
                  data-muted={isMuted ? 'true' : undefined}
                >
                  <div className="tbx-active-track-main tbx-active-track-static">
                    <InstrumentArt id={row.instrument} size={20} />
                    <span className="tbx-active-track-name">{meta.shortName}</span>
                  </div>
                  <button
                    type="button"
                    className="tbx-track-icon-btn"
                    aria-label={
                      isMuted ? `Bật tiếng ${meta.shortName}` : `Tắt tiếng ${meta.shortName}`
                    }
                    aria-pressed={isMuted}
                    onClick={() => handleToggleMute(row.id)}
                  >
                    <Icon name="am-luong" size={15} />
                    {isMuted && <span className="tbx-track-mute-slash" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className="tbx-track-icon-btn tbx-track-del-btn"
                    aria-label={`Bỏ hàng ${meta.name}`}
                    onClick={() => removeRow(row.id)}
                  >
                    <Icon name="xoa" size={14} />
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
