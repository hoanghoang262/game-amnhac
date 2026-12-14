import { type KeySig, MAX_SCORE_BARS, type ScoreTimeSig } from '@vonhac/contracts'
import {
  addBarToLine,
  appendLine,
  barCount,
  effectiveLineBars,
  G_CLEF,
  hasPickup,
  setKey,
  setTimeSig,
  TIME_2,
  TIME_3,
  TIME_4,
} from '@vonhac/core'
import { Check, GripVertical, Sparkles } from 'lucide-react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  apply,
  assembleAll,
  commit,
  getEditor,
  isAssemblyReady,
  setAssemblyPiece,
  useEditor,
} from '@/entities/score'
import { setDecorTool } from '@/features/canvas-decor'
import { beginDockPress, type DragKind } from '@/features/place-note'
import { audio } from '@/shared/audio'
import { showToast } from '@/shared/lib/toast'

const TIME_SIGS: readonly { sig: ScoreTimeSig; tone: 'sky' | 'orange' | 'emerald' }[] = [
  { sig: '2/4', tone: 'sky' },
  { sig: '3/4', tone: 'orange' },
  { sig: '4/4', tone: 'emerald' },
]

const KEY_SIGS: readonly { key: KeySig; badge: string; title: string }[] = [
  { key: 'C', badge: 'C', title: 'Đô trưởng (không dấu hóa)' },
  { key: 'G', badge: '1♯', title: 'Son trưởng (1 dấu thăng Fa♯)' },
  { key: 'F', badge: '1♭', title: 'Pha trưởng (1 dấu giáng Si♭)' },
  { key: 'D', badge: '2♯', title: 'Rê trưởng (2 dấu thăng Fa♯ Đô♯)' },
]

function GripDots() {
  return (
    <span className="jigsaw-grip" aria-hidden="true">
      <GripVertical size={12} strokeWidth={2.2} />
    </span>
  )
}

function DoneBadge() {
  return (
    <span className="jigsaw-done-badge" aria-hidden="true">
      <Check size={11} strokeWidth={3} color="#ffffff" />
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
  // Genuine Bravura SMuFL G_CLEF (x: 0..671, y: -1098..658) scaled cleanly inside 34×42 with zero clip
  return (
    <svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true" className="jigsaw-art-svg">
      <path d={G_CLEF} fill="#dc2626" transform="translate(9.75 25.8) scale(0.0216)" />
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
  return <Sparkles size={15} strokeWidth={2.2} color="currentColor" aria-hidden="true" />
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

  const appendPhrase = () => {
    const cur = getEditor().score
    const r = appendLine(cur, 4)
    if (apply(r)) {
      const lines = effectiveLineBars(r.ok ? r.score : cur)
      chime(72)
      showToast(`Đã thêm Câu ${lines.length}!`, 1800)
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
    const cur = getEditor().score
    const lastLine = Math.max(0, effectiveLineBars(cur).length - 1)
    const r = addBarToLine(cur, lastLine)
    if (apply(r)) {
      chime(65)
      showToast(`Đã thêm 1 Ô nhịp vào Câu ${lastLine + 1}!`, 1800)
    }
  }

  const handleTapEndBar = () => {
    setDecorTool({ mode: 'off' })
    setAssemblyPiece('hasEndBar', true)
    chime(72)
    showToast('Đã đặt Vạch kết thúc!', 1800)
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
      {/* Row 1: Khuông 5 dòng + Khóa Son */}
      <section className="jigsaw-section" aria-label="Khuông nhạc và khóa Son">
        <span className="jigsaw-sec-label">KHUÔNG &amp; KHÓA</span>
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
              startPress(e, { kind: 'piece', piece: 'staff' }, 'Khuông 5 dòng', handleTapStaff)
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
              {assembly.hasStaff ? '+ Thêm Câu mới' : '5 dòng · Câu 1'}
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
      </section>

      {/* Row 2: Số chỉ nhịp (2/4, 3/4, 4/4) */}
      <section className="jigsaw-section" aria-label="Số chỉ nhịp">
        <span className="jigsaw-sec-label">SỐ CHỈ NHỊP</span>
        <div className="jigsaw-grid-3">
          {TIME_SIGS.map(({ sig, tone }) => {
            const [num] = sig.split('/')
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
                <svg
                  className="jigsaw-ts-svg"
                  width="32"
                  height="42"
                  viewBox="0 0 36 48"
                  aria-hidden="true"
                >
                  <path
                    d={num === '2' ? TIME_2 : num === '3' ? TIME_3 : TIME_4}
                    fill="currentColor"
                    transform={`translate(${num === '4' ? 9.5 : 10} 12.5) scale(0.036)`}
                  />
                  <path
                    d={TIME_4}
                    fill="currentColor"
                    transform="translate(9.5 34.5) scale(0.036)"
                  />
                </svg>
              </button>
            )
          })}
        </div>
      </section>

      {/* Row 3: Ô nhịp & Kết thúc */}
      <section className="jigsaw-section" aria-label="Ô nhịp và vạch kết thúc">
        <span className="jigsaw-sec-label">Ô NHỊP &amp; KẾT THÚC</span>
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
            title="Kéo vào cuối khuông hoặc bấm để đặt Vạch kết thúc"
            onPointerDown={(e) =>
              startPress(e, { kind: 'piece', piece: 'endbar' }, 'Vạch kết thúc', handleTapEndBar)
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
            <span className="jigsaw-tile-title">Vạch kết thúc</span>
            <span className="jigsaw-tile-sub">Kết bài</span>
          </button>
        </div>
      </section>

      {/* Row 4: Hóa biểu đầu khuông (proper scope: Staff Header!) */}
      <section className="jigsaw-section" aria-label="Hóa biểu đầu khuông">
        <span className="jigsaw-sec-label">HÓA BIỂU ĐẦU KHUÔNG</span>
        <div className="jigsaw-key-row" role="radiogroup" aria-label="Chọn hóa biểu đầu khuông">
          {KEY_SIGS.map((ks) => {
            const active = score.key === ks.key
            return (
              <button
                key={ks.key}
                type="button"
                role="radio"
                aria-checked={active}
                title={ks.title}
                className="jigsaw-key-pill"
                data-active={active ? 'true' : undefined}
                onClick={() => {
                  commit(setKey(getEditor().score, ks.key))
                  showToast(`Hóa biểu: ${ks.title}`, 1600)
                }}
              >
                {ks.badge}
              </button>
            )
          })}
        </div>
      </section>

      {/* Bottom: 1-tap Tạo khung nhanh */}
      <div className="jigsaw-footer">
        <button
          type="button"
          className="jigsaw-assemble-btn"
          onClick={() => {
            assembleAll()
            playFanfareChime()
            showToast('Đã tạo khung nhạc nhanh!', 1600)
          }}
        >
          <SparkleSvg />
          <span>Tạo khung nhanh</span>
        </button>
      </div>
    </div>
  )
}
