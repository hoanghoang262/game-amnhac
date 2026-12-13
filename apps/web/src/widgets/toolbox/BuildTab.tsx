import {
  MAX_SCORE_BARS,
  type MelodyInstrument,
  type PercId,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addBar,
  addMelodyTrack,
  barCount,
  G_CLEF,
  hasPickup,
  setMelodyTrackInstrument,
  setTimeSig,
} from '@vonhac/core'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  apply,
  assembleAll,
  commit,
  getEditor,
  isAssemblyReady,
  setActiveMelody,
  setAssemblyPiece,
  showStaff,
  useEditor,
} from '@/entities/score'
import { setDecorTool } from '@/features/canvas-decor'
import { beginDockPress, type DragKind } from '@/features/place-note'
import { setLiveTrack } from '@/features/playback'
import { addRow } from '@/features/rhythm-edit'
import { audio, previewPerc } from '@/shared/audio'
import { melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { InstrumentArt } from '@/shared/ui'

const TIME_SIGS: readonly { sig: ScoreTimeSig; tone: 'sky' | 'orange' | 'emerald' }[] = [
  { sig: '2/4', tone: 'sky' },
  { sig: '3/4', tone: 'orange' },
  { sig: '4/4', tone: 'emerald' },
]

const MELODY_TILES: readonly { id: MelodyInstrument; label: string }[] = [
  { id: 'piano', label: 'Piano' },
  { id: 'xylophone', label: 'Mộc cầm' },
  { id: 'sao', label: 'Sáo' },
  { id: 'dan-bau', label: 'Đàn bầu' },
]

const PERC_TILES: readonly { id: PercId; label: string }[] = [
  { id: 'trong', label: 'Trống' },
  { id: 'thanh-phach', label: 'Phách' },
  { id: 'song-loan', label: 'Song loan' },
]

function GripDots() {
  return (
    <span className="jigsaw-grip" aria-hidden="true">
      <svg width="8" height="12" viewBox="0 0 8 12" fill="currentColor" aria-hidden="true">
        <circle cx="2" cy="2" r="1.2" />
        <circle cx="6" cy="2" r="1.2" />
        <circle cx="2" cy="6" r="1.2" />
        <circle cx="6" cy="6" r="1.2" />
        <circle cx="2" cy="10" r="1.2" />
        <circle cx="6" cy="10" r="1.2" />
      </svg>
    </span>
  )
}

function DoneBadge() {
  return (
    <span className="jigsaw-done-badge" aria-hidden="true">
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path
          d="M2.4 6.2L5 8.8L9.8 3.4"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

function StaffSvg() {
  return (
    <svg width="56" height="32" viewBox="0 0 56 32" aria-hidden="true" className="jigsaw-art-svg">
      {[5, 10.5, 16, 21.5, 27].map((y) => (
        <line
          key={y}
          x1="4"
          x2="52"
          y1={y}
          y2={y}
          stroke="#0f766e"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      ))}
    </svg>
  )
}

function ClefSvg() {
  return (
    <svg width="34" height="40" viewBox="0 0 34 40" aria-hidden="true" className="jigsaw-art-svg">
      <path d={G_CLEF} fill="#dc2626" transform="translate(8 27) scale(0.029)" />
    </svg>
  )
}

function MeasureSvg() {
  return (
    <svg width="52" height="30" viewBox="0 0 52 30" aria-hidden="true" className="jigsaw-art-svg">
      {[6, 11, 16, 21, 26].map((y) => (
        <line key={y} x1="4" x2="48" y1={y} y2={y} stroke="#c7d2fe" strokeWidth="1.4" />
      ))}
      <rect x="13" y="6" width="26" height="20" fill="#eef2ff" fillOpacity="0.85" />
      <line
        x1="13"
        x2="13"
        y1="5"
        y2="27"
        stroke="#4f46e5"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <line
        x1="39"
        x2="39"
        y1="5"
        y2="27"
        stroke="#4f46e5"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="22" cy="16" r="2.2" fill="#6366f1" />
      <circle cx="30" cy="16" r="2.2" fill="#6366f1" />
    </svg>
  )
}

function EndBarSvg() {
  return (
    <svg width="52" height="30" viewBox="0 0 52 30" aria-hidden="true" className="jigsaw-art-svg">
      {[6, 11, 16, 21, 26].map((y) => (
        <line key={y} x1="4" x2="40" y1={y} y2={y} stroke="#ddd6fe" strokeWidth="1.4" />
      ))}
      <line x1="34" x2="34" y1="5" y2="27" stroke="#7c3aed" strokeWidth="2" strokeLinecap="round" />
      <line
        x1="40"
        x2="40"
        y1="5"
        y2="27"
        stroke="#7c3aed"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function SparkleSvg() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 2L11.8 7.5L17.5 9.2L11.8 11L10 16.5L8.2 11L2.5 9.2L8.2 7.5L10 2Z"
        fill="#f59e0b"
      />
      <path
        d="M15.8 2.5L16.5 4.5L18.5 5.2L16.5 5.9L15.8 7.9L15.1 5.9L13.1 5.2L15.1 4.5L15.8 2.5Z"
        fill="#fbbf24"
      />
    </svg>
  )
}

function playPickupClick() {
  void audio.unlock()
  const t = audio.now() + 0.005
  audio.noteWith('xylophone', 79, t, 0.09)
}

function playSnapChime(baseMidi: number) {
  void audio.unlock()
  const t = audio.now() + 0.008
  audio.noteWith('xylophone', baseMidi, t, 0.24)
  audio.noteWith('xylophone', baseMidi + 4, t + 0.055, 0.32)
}

function playFanfareChime() {
  void audio.unlock()
  const t = audio.now() + 0.01
  const notes = [72, 76, 79, 84]
  notes.forEach((midi, idx) => {
    audio.noteWith('xylophone', midi, t + idx * 0.07, idx === notes.length - 1 ? 0.55 : 0.26)
  })
}

function chime(midi: number) {
  playSnapChime(midi)
}

function makeCardGhost(btn: HTMLButtonElement, fallbackLabel: string): HTMLElement {
  const el = document.createElement('div')
  const visual = btn.querySelector('svg, img, .jigsaw-ts-nums')
  if (visual) {
    el.appendChild(visual.cloneNode(true))
  }
  const span = document.createElement('span')
  span.textContent = fallbackLabel
  span.style.fontSize = '0.78rem'
  span.style.fontWeight = '800'
  el.appendChild(span)
  return el
}

/**
 * Tab 1 ("Ghép"): Tactile wooden jigsaw tray for assembling a blank sheet piece-by-piece
 * (`Khuông nhạc`, `Khóa Son`, `2/4 · 3/4 · 4/4`, `Ô nhịp |`, `Vạch kết ||`) plus draggable
 * melodic & percussion instruments. Every tile supports silky drag-and-drop AND 1-tap click!
 */
export function BuildTab() {
  const score = useEditor((s) => s.score)
  const assembly = useEditor((s) => s.assembly)

  const normalBars = barCount(score) - (hasPickup(score) ? 1 : 0)
  const canAddBar = normalBars < MAX_SCORE_BARS
  const ready = isAssemblyReady(assembly)

  const activeMelodyInsts = new Set<MelodyInstrument>([
    score.melody.instrument,
    ...score.extraMelodies.map((m) => m.instrument),
  ])
  const activePercInsts = new Set<PercId>(score.rhythm.map((r) => r.instrument))

  const appendPhrase = () => {
    let cur = getEditor().score
    let added = 0
    for (let i = 0; i < 4; i++) {
      const r = addBar(cur)
      if (!r.ok) {
        if (added === 0) apply(r)
        break
      }
      cur = r.score
      added += 1
    }
    if (added > 0) {
      commit(cur)
      const phraseNum = Math.max(2, Math.ceil((barCount(cur) - (hasPickup(cur) ? 1 : 0)) / 4))
      chime(72)
      showToast(`Đã thêm Câu ${phraseNum}!`, 1800)
    }
  }

  const handleTapStaff = () => {
    setDecorTool({ mode: 'off' })
    if (!getEditor().assembly.hasStaff) {
      setAssemblyPiece('hasStaff', true)
      chime(67)
      showToast('Đã đặt Khuông nhạc!', 1800)
      return
    }
    appendPhrase()
  }

  const handleTapClef = () => {
    setDecorTool({ mode: 'off' })
    const wasReady = isAssemblyReady(getEditor().assembly)
    setAssemblyPiece('hasClef', true)
    if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
    else chime(69)
    showToast('Đã đặt Khóa Son!', 1800)
  }

  const handleTapTimeSig = (sig: ScoreTimeSig) => {
    setDecorTool({ mode: 'off' })
    const wasReady = isAssemblyReady(getEditor().assembly)
    apply(setTimeSig(getEditor().score, sig))
    setAssemblyPiece('hasTimeSig', true)
    if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
    else chime(71)
    showToast(`Đã chọn nhịp ${sig}!`, 1800)
  }

  const handleTapBarline = () => {
    setDecorTool({ mode: 'off' })
    setAssemblyPiece('hasStaff', true)
    const r = addBar(getEditor().score)
    if (apply(r)) {
      chime(65)
      showToast('Đã thêm 1 Ô nhịp!', 1800)
    }
  }

  const handleTapEndBar = () => {
    setDecorTool({ mode: 'off' })
    setAssemblyPiece('hasEndBar', true)
    chime(72)
    showToast('Đã đặt Vạch kết ||!', 1800)
  }

  const handleTapMelody = (instrument: MelodyInstrument) => {
    setDecorTool({ mode: 'off' })
    void audio.unlock()
    audio.noteWith(instrument, 72, audio.now() + 0.01, 0.45)
    const ed = getEditor()
    if (!ed.assembly.hasStaff) {
      apply(setMelodyTrackInstrument(ed.score, 'melody', instrument))
      setLiveTrack('melody', { instrument })
      assembleAll()
      showToast(`Bắt đầu với ${melodyMeta(instrument).shortName}!`, 1800)
      return
    }
    const beforeIds = new Set(ed.score.extraMelodies.map((m) => m.id))
    const res = addMelodyTrack(ed.score, instrument)
    if (res.ok) {
      apply(res)
      showStaff()
      const added = res.score.extraMelodies.find((m) => !beforeIds.has(m.id))
      if (added) setActiveMelody(added.id)
      showToast(`Đã thêm ${melodyMeta(instrument).shortName}!`, 1800)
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
      showToast(`Đã thêm ${percMeta(id).shortName}!`, 1800)
    }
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
      () => makeCardGhost(btn, label),
      onTap,
      () => {
        setDecorTool({ mode: 'off' })
        playPickupClick()
      },
    )
  }

  return (
    <div className="tbx-stack tbx-build-stack">
      {/* Row 1: Khuông nhạc + Khóa Son */}
      <div className="jigsaw-grid-2">
        <button
          type="button"
          className="jigsaw-tile jigsaw-tone-teal"
          data-done={assembly.hasStaff ? 'true' : undefined}
          aria-label={
            assembly.hasStaff
              ? 'Khuông nhạc — kéo hoặc bấm để thêm Câu mới'
              : 'Khuông nhạc (5 dòng kẻ)'
          }
          title={
            assembly.hasStaff
              ? 'Kéo hoặc bấm để thêm Câu mới (+4 ô)'
              : 'Kéo vào trang để đặt Khuông nhạc'
          }
          onPointerDown={(e) =>
            startPress(e, { kind: 'piece', piece: 'staff' }, 'Khuông nhạc', handleTapStaff)
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleTapStaff()
            }
          }}
        >
          <GripDots />
          {assembly.hasStaff && <DoneBadge />}
          <span className="jigsaw-tile-visual">
            <StaffSvg />
          </span>
          <span className="jigsaw-tile-title">Khuông nhạc</span>
          <span className="jigsaw-tile-sub">
            {assembly.hasStaff ? '+ Thêm Câu mới' : 'Dòng 5 dòng kẻ'}
          </span>
        </button>

        <button
          type="button"
          className="jigsaw-tile jigsaw-tone-coral"
          data-done={assembly.hasClef ? 'true' : undefined}
          aria-label="Khóa Son"
          title="Kéo vào đầu khuông hoặc bấm để đặt Khóa Son"
          onPointerDown={(e) =>
            startPress(e, { kind: 'piece', piece: 'clef' }, 'Khóa Son', handleTapClef)
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleTapClef()
            }
          }}
        >
          <GripDots />
          {assembly.hasClef && <DoneBadge />}
          <span className="jigsaw-tile-visual">
            <ClefSvg />
          </span>
          <span className="jigsaw-tile-title">Khóa Son</span>
          <span className="jigsaw-tile-sub">Đầu khuông</span>
        </button>
      </div>

      {/* Row 2: Nhịp điệu (2/4, 3/4, 4/4) */}
      <section className="jigsaw-section" aria-label="Nhịp điệu">
        <span className="jigsaw-sec-label">NHỊP ĐIỆU</span>
        <div className="jigsaw-grid-3">
          {TIME_SIGS.map(({ sig, tone }) => {
            const [num, den] = sig.split('/')
            const active = assembly.hasTimeSig && score.timeSig === sig
            return (
              <button
                key={sig}
                type="button"
                className={`jigsaw-tile jigsaw-ts-tile jigsaw-tone-${tone}`}
                data-active={active ? 'true' : undefined}
                aria-pressed={active}
                aria-label={`Nhịp ${sig}`}
                title={`Kéo hoặc bấm để đặt nhịp ${sig}`}
                onPointerDown={(e) =>
                  startPress(e, { kind: 'piece', piece: 'timesig', sig }, `Nhịp ${sig}`, () =>
                    handleTapTimeSig(sig),
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleTapTimeSig(sig)
                  }
                }}
              >
                {active && <DoneBadge />}
                <span className="jigsaw-ts-nums" aria-hidden="true">
                  <span>{num}</span>
                  <span>{den}</span>
                </span>
                <span className="jigsaw-ts-caption">{sig}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Row 3: Ô nhịp & Kết */}
      <section className="jigsaw-section" aria-label="Ô nhịp và vạch kết">
        <span className="jigsaw-sec-label">Ô NHỊP &amp; KẾT</span>
        <div className="jigsaw-grid-2">
          <button
            type="button"
            className="jigsaw-tile jigsaw-tone-indigo"
            disabled={!canAddBar}
            aria-label="Ô nhịp — thêm 1 ô"
            title="Kéo vào khuông hoặc bấm để thêm 1 Ô nhịp"
            onPointerDown={(e) => {
              if (!canAddBar) return
              startPress(e, { kind: 'piece', piece: 'barline' }, 'Ô nhịp |', handleTapBarline)
            }}
            onKeyDown={(e) => {
              if (canAddBar && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                handleTapBarline()
              }
            }}
          >
            <GripDots />
            <span className="jigsaw-tile-visual">
              <MeasureSvg />
            </span>
            <span className="jigsaw-tile-title">Ô nhịp |</span>
            <span className="jigsaw-tile-sub">Thêm 1 ô</span>
          </button>

          <button
            type="button"
            className="jigsaw-tile jigsaw-tone-violet"
            data-done={assembly.hasEndBar ? 'true' : undefined}
            aria-label="Vạch kết đôi"
            title="Kéo vào cuối khuông hoặc bấm để đặt Vạch kết ||"
            onPointerDown={(e) =>
              startPress(e, { kind: 'piece', piece: 'endbar' }, 'Vạch kết ||', handleTapEndBar)
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                handleTapEndBar()
              }
            }}
          >
            <GripDots />
            {assembly.hasEndBar && <DoneBadge />}
            <span className="jigsaw-tile-visual">
              <EndBarSvg />
            </span>
            <span className="jigsaw-tile-title">Vạch kết ||</span>
            <span className="jigsaw-tile-sub">Kết bài</span>
          </button>
        </div>
      </section>

      {/* Row 4: Kéo thêm nhạc cụ */}
      <section className="jigsaw-section" aria-label="Kéo thêm nhạc cụ">
        <span className="jigsaw-sec-label">KÉO THÊM NHẠC CỤ</span>
        <div className="jigsaw-inst-grid">
          {MELODY_TILES.map((item) => {
            const present = assembly.hasStaff && activeMelodyInsts.has(item.id)
            return (
              <button
                key={item.id}
                type="button"
                className="jigsaw-inst-tile"
                data-present={present ? 'true' : undefined}
                aria-label={`Thêm ${item.label}`}
                title={`Kéo vào trang hoặc bấm để thêm ${item.label}`}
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
                {present && <span className="jigsaw-present-dot" aria-hidden="true" />}
                <InstrumentArt id={item.id} size={20} />
                <span className="jigsaw-inst-label">{item.label}</span>
              </button>
            )
          })}
          {PERC_TILES.map((item) => {
            const present = activePercInsts.has(item.id)
            return (
              <button
                key={item.id}
                type="button"
                className="jigsaw-inst-tile jigsaw-inst-perc"
                data-present={present ? 'true' : undefined}
                aria-label={`Thêm ${item.label}`}
                title={`Kéo vào trang hoặc bấm để thêm ${item.label}`}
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
                {present && <span className="jigsaw-present-dot" aria-hidden="true" />}
                <InstrumentArt id={item.id} size={20} />
                <span className="jigsaw-inst-label">{item.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Bottom: 4-step status chips + 1-tap Dựng khung sẵn */}
      <div className="jigsaw-footer">
        <div className="jigsaw-steps" role="status" aria-label="Tiến độ dựng khung nhạc">
          <span className="jigsaw-step" data-done={assembly.hasStaff ? 'true' : undefined}>
            Khuông{assembly.hasStaff ? ' ✓' : ''}
          </span>
          <span className="jigsaw-step-sep" aria-hidden="true">
            ·
          </span>
          <span
            className="jigsaw-step"
            data-done={assembly.hasClef ? 'true' : undefined}
            data-next={assembly.hasStaff && !assembly.hasClef ? 'true' : undefined}
          >
            Khóa{assembly.hasClef ? ' ✓' : ''}
          </span>
          <span className="jigsaw-step-sep" aria-hidden="true">
            ·
          </span>
          <span
            className="jigsaw-step"
            data-done={assembly.hasTimeSig ? 'true' : undefined}
            data-next={assembly.hasClef && !assembly.hasTimeSig ? 'true' : undefined}
          >
            Nhịp{assembly.hasTimeSig ? ' ✓' : ''}
          </span>
          <span className="jigsaw-step-sep" aria-hidden="true">
            ·
          </span>
          <span
            className="jigsaw-step"
            data-done={assembly.hasEndBar ? 'true' : undefined}
            data-next={ready && !assembly.hasEndBar ? 'true' : undefined}
          >
            Kết{assembly.hasEndBar ? ' ✓' : ''}
          </span>
        </div>

        <button
          type="button"
          className="jigsaw-assemble-btn"
          onClick={() => {
            assembleAll()
            playFanfareChime()
            showToast('Đã dựng sẵn khung nhạc!', 1600)
          }}
        >
          <SparkleSvg />
          <span>Dựng khung sẵn</span>
        </button>
      </div>
    </div>
  )
}
