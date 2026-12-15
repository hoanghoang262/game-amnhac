import type { AccidentalKind } from '@vonhac/contracts'
import { ACC_NATURAL, setNoteAccidentalOnTrack } from '@vonhac/core'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { apply, getEditor, setEraseMode, setTool, useEditor } from '@/entities/score'
import { setDecorTool } from '@/features/canvas-decor'
import { hearSelected, selectedNote, toggleTieSelected } from '@/features/edit-note'
import { beginDockPress, type DragKind } from '@/features/place-note'
import { audio } from '@/shared/audio'
import { showToast } from '@/shared/lib/toast'
import { NoteGlyph, valueName } from '@/shared/ui'

interface DurationTileSpec {
  base: number
  shortName: string
  beatChip: string
  noteName: string
  restName: string
  noteTip: string
  restTip: string
  color: string
  tipAlign: 'left' | 'center' | 'right'
  topRow?: boolean
}

/** 5 durations arranged on a flush edge-to-edge 6-track grid (3 on row 1 + 2 wide 50% cards on row 2 — ZERO side gaps). */
const DURATION_TILES: readonly DurationTileSpec[] = [
  {
    base: 16,
    shortName: 'Tròn',
    beatChip: '4 ph.',
    noteName: 'Nốt tròn (4 phách)',
    restName: 'Lặng tròn',
    noteTip: 'Nốt tròn · 4 phách',
    restTip: 'Lặng tròn · 4 phách',
    color: '#e11d48',
    tipAlign: 'left',
    topRow: true,
  },
  {
    base: 8,
    shortName: 'Trắng',
    beatChip: '2 ph.',
    noteName: 'Nốt trắng (2 phách)',
    restName: 'Lặng trắng',
    noteTip: 'Nốt trắng · 2 phách',
    restTip: 'Lặng trắng · 2 phách',
    color: '#ea580c',
    tipAlign: 'center',
    topRow: true,
  },
  {
    base: 4,
    shortName: 'Đen',
    beatChip: '1 ph.',
    noteName: 'Nốt đen (1 phách)',
    restName: 'Lặng đen',
    noteTip: 'Nốt đen · 1 phách',
    restTip: 'Lặng đen · 1 phách',
    color: '#15803d',
    tipAlign: 'right',
    topRow: true,
  },
  {
    base: 2,
    shortName: 'Đơn',
    beatChip: '½ ph.',
    noteName: 'Móc đơn (½ phách)',
    restName: 'Lặng đơn',
    noteTip: 'Móc đơn · ½ phách',
    restTip: 'Lặng đơn · ½ phách',
    color: '#0284c7',
    tipAlign: 'left',
  },
  {
    base: 1,
    shortName: 'Kép',
    beatChip: '¼ ph.',
    noteName: 'Móc kép (¼ phách)',
    restName: 'Lặng kép',
    noteTip: 'Móc kép · ¼ phách',
    restTip: 'Lặng kép · ¼ phách',
    color: '#4338ca',
    tipAlign: 'right',
  },
]

const NOTE_ACCIDENTALS: readonly {
  kind: AccidentalKind
  glyph: string
  label: string
  tip: string
  colAlign: 'left' | 'center' | 'right'
}[] = [
  {
    kind: 'sharp',
    glyph: '♯',
    label: 'Thăng',
    tip: 'Dấu thăng (♯) · Kéo vào nốt',
    colAlign: 'left',
  },
  {
    kind: 'flat',
    glyph: '♭',
    label: 'Giáng',
    tip: 'Dấu giáng (♭) · Kéo vào nốt',
    colAlign: 'center',
  },
  {
    kind: 'natural',
    glyph: '♮',
    label: 'Bình',
    tip: 'Dấu bình (♮) · Kéo vào nốt',
    colAlign: 'right',
  },
]

/** Engraved SMuFL-grade accidental glyphs (sharp, flat, natural) — optically centered in 24×28. */
function EngravedAccidentalSvg({ kind }: { kind: AccidentalKind }) {
  if (kind === 'sharp') {
    return (
      <svg width="24" height="28" viewBox="0 0 24 28" fill="none" aria-hidden="true">
        <path
          d="M8.6 4v20.4M15.4 2.6V23"
          stroke="currentColor"
          strokeWidth="1.95"
          strokeLinecap="round"
        />
        <path
          d="M4.2 12.5L19.8 8.5v3.1L4.2 15.6zM4.2 19.5L19.8 15.5v3.1L4.2 22.6z"
          fill="currentColor"
        />
      </svg>
    )
  }
  if (kind === 'flat') {
    return (
      <svg width="22" height="28" viewBox="0 0 22 28" fill="none" aria-hidden="true">
        <path d="M7.6 3.2v21.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M7.4 15c3.2-2.6 7.8-2.3 8.8.7.9 2.7-1.4 6.2-8.8 9.2V15zm2 1.8V22c3.2-1.5 4.6-3.4 4.1-4.9-.4-1.2-2.1-1.4-4.1-.3z"
        />
      </svg>
    )
  }
  return (
    <svg width="20" height="28" viewBox="0 0 20 28" fill="none" aria-hidden="true">
      <path d={ACC_NATURAL} fill="currentColor" transform="translate(7.1 14) scale(0.034)" />
    </svg>
  )
}

/** Engraved dotted quarter note glyph for Chấm dôi. */
function DotGlyphSvg() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M13.6 4.8v14.8" stroke="#b45309" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse
        cx="9.4"
        cy="19.8"
        rx="4.6"
        ry="3.3"
        transform="rotate(-22 9.4 19.8)"
        fill="#d97706"
      />
      <circle cx="20.6" cy="19" r="3.2" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
    </svg>
  )
}

/** Calligraphic tapered musical slur/tie arc (SMuFL engraving weight). */
function TieArcSvg() {
  return (
    <svg width="32" height="22" viewBox="0 0 32 22" fill="none" aria-hidden="true">
      <path d="M3 16C9.5 4.2 22.5 4.2 29 16C22.4 8.2 9.6 8.2 3 16Z" fill="#0284c7" />
    </svg>
  )
}

/** Crisp angled tactile classroom eraser icon. */
function EraserSvg() {
  return (
    <svg width="26" height="26" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <g transform="rotate(-30 18 18)">
        <rect
          x="5.5"
          y="10.5"
          width="13.5"
          height="15"
          rx="3.5"
          fill="#fb7185"
          stroke="#be123c"
          strokeWidth="1.9"
        />
        <rect
          x="18.5"
          y="10.5"
          width="12"
          height="15"
          rx="3.5"
          fill="#60a5fa"
          stroke="#1d4ed8"
          strokeWidth="1.9"
        />
        <rect x="17.5" y="10.5" width="3" height="15" fill="#ffffff" />
        <path
          d="M8.5 13.8h7"
          stroke="#ffffff"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.65"
        />
      </g>
    </svg>
  )
}

function makeNoteGhost(btn: HTMLButtonElement, label: string): HTMLElement {
  const el = document.createElement('div')
  const svg = btn.querySelector('svg')
  if (svg) el.appendChild(svg.cloneNode(true))
  const span = document.createElement('span')
  span.textContent = label
  span.style.fontSize = '0.78rem'
  span.style.fontWeight = '800'
  el.appendChild(span)
  return el
}

function playPickupTick() {
  void audio.unlock()
  audio.noteWith('xylophone', 79, audio.now() + 0.005, 0.08)
}

/**
 * Icon-First Engraved Drawer 2 ("Nốt nhạc") — 3 clean scopes + hover tooltips:
 * 1. `TRƯỜNG ĐỘ` (5 aligned 1-to-1 columns: Row 1 = 5 SMuFL Notes, Row 2 = 5 matching SMuFL Rests)
 * 2. `DẤU HÓA` (3 equal icon-first engraved vector tiles: ♯ · ♭ · ♮)
 * 3. `BIẾN ĐỔI & TẨY` (3 equal icon-first tiles: Chấm dôi · Dấu nối · Tẩy nốt)
 */
export function NotesTab() {
  const tool = useEditor((s) => s.tool)
  const eraseMode = useEditor((s) => s.eraseMode)
  const selection = useEditor((s) => s.selection)

  const selNote = selection?.kind === 'note' ? selectedNote() : null
  const canDot = tool.base !== 1 && tool.base !== 16

  const pickNoteValue = (base: number, rest = false) => {
    setDecorTool({ mode: 'off' })
    const keepDot = tool.dot && base !== 1 && base !== 16
    setTool({ base, rest, dot: keepDot })
  }

  const startValuePress = (
    e: ReactPointerEvent<HTMLButtonElement>,
    base: number,
    rest: boolean,
    label: string,
  ) => {
    const btn = e.currentTarget
    beginDockPress(
      e.nativeEvent,
      { kind: 'value' },
      () => makeNoteGhost(btn, label),
      () => pickNoteValue(base, rest),
      () => {
        pickNoteValue(base, rest)
        playPickupTick()
      },
    )
  }

  const startModifierPress = (
    e: ReactPointerEvent<HTMLButtonElement>,
    kind: Extract<DragKind, { kind: 'modifier' | 'accidental' }>,
    label: string,
    onTap: () => void,
  ) => {
    const btn = e.currentTarget
    beginDockPress(
      e.nativeEvent,
      kind,
      () => makeNoteGhost(btn, label),
      onTap,
      () => {
        setDecorTool({ mode: 'off' })
        playPickupTick()
      },
    )
  }

  const handleTapDot = () => {
    setDecorTool({ mode: 'off' })
    if (!canDot) {
      showToast('Kéo Chấm dôi thả trực tiếp lên nốt trắng, nốt đen hoặc móc đơn!', 2000)
      return
    }
    setTool({ dot: !tool.dot })
  }

  const handleTapTie = () => {
    setDecorTool({ mode: 'off' })
    if (!selNote) {
      showToast('Chọn 1 nốt hoặc kéo Dấu nối thả lên nốt!', 2000)
      return
    }
    toggleTieSelected()
  }

  const handleToggleAccidental = (kind: AccidentalKind) => {
    setDecorTool({ mode: 'off' })
    if (!selNote || selNote.p === null) {
      showToast('Chọn 1 nốt nhạc trên khuông để đặt dấu hóa!', 2000)
      return
    }
    const nextAcc = selNote.acc === kind ? undefined : kind
    if (
      apply(
        setNoteAccidentalOnTrack(
          getEditor().score,
          selNote.trackId,
          selNote.bar,
          selNote.index,
          nextAcc,
        ),
        { bar: selNote.bar },
      )
    ) {
      hearSelected()
    }
  }

  return (
    <div className="tbx-notes-layout">
      <div className="tbx-stack tbx-notes-main">
        {/* Scope 1: HÌNH NỐT — Flush edge-to-edge 6-track grid (3 stacked on row 1 + 2 full-width horizontal cards on row 2) */}
        <section className="jigsaw-section" aria-label="Hình nốt nhạc">
          <span className="jigsaw-sec-label">HÌNH NỐT</span>
          <div className="nt-grid-5-flush" role="radiogroup" aria-label="Chọn hình nốt nhạc">
            {DURATION_TILES.map((col) => {
              const active = !eraseMode && !tool.rest && tool.base === col.base
              const label = valueName(col.base, false)
              const isWide = !col.topRow
              return (
                <button
                  key={`n-${col.base}`}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={col.noteName}
                  data-tip={col.noteTip}
                  data-tip-align={col.tipAlign}
                  data-tip-pos={col.topRow ? 'bottom' : undefined}
                  className={`nt-icon-tile nt-note-tile value-chip${isWide ? ' nt-tile-wide' : ''}`}
                  data-note-base={col.base}
                  data-active={active ? 'true' : undefined}
                  onPointerDown={(e) => startValuePress(e, col.base, false, label)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      pickNoteValue(col.base, false)
                    }
                  }}
                >
                  <NoteGlyph d={col.base} rest={false} size={34} color={col.color} />
                  <span className="nt-tile-meta" aria-hidden="true">
                    <span className="nt-tile-name">{col.shortName}</span>
                    <span className="nt-beat-badge">{col.beatChip}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Scope 2: DẤU LẶNG — Matching flush edge-to-edge 6-track grid with large rest glyphs + clear Vietnamese names */}
        <section className="jigsaw-section" aria-label="Dấu lặng">
          <span className="jigsaw-sec-label">DẤU LẶNG</span>
          <div className="nt-grid-5-flush" role="radiogroup" aria-label="Chọn dấu lặng">
            {DURATION_TILES.map((col) => {
              const active = !eraseMode && tool.rest && tool.base === col.base
              const isWide = !col.topRow
              return (
                <button
                  key={`r-${col.base}`}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={col.restName}
                  data-tip={col.restTip}
                  data-tip-align={col.tipAlign}
                  className={`nt-icon-tile nt-rest-tile value-chip${isWide ? ' nt-tile-wide' : ''}`}
                  data-active={active ? 'true' : undefined}
                  onPointerDown={(e) => startValuePress(e, col.base, true, col.restName)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      pickNoteValue(col.base, true)
                    }
                  }}
                >
                  <NoteGlyph d={col.base} rest={true} size={29} color="#7c3aed" />
                  <span className="nt-tile-meta" aria-hidden="true">
                    <span className="nt-tile-name">{col.shortName}</span>
                    <span className="nt-beat-badge">{col.beatChip}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Scope 3: DẤU HÓA (♯ Thăng · ♭ Giáng · ♮ Bình) — Flush 3-column grid with crisp labels */}
        <section className="jigsaw-section" aria-label="Dấu hóa nốt">
          <span className="jigsaw-sec-label">DẤU HÓA</span>
          <div className="nt-grid-3-icons" role="group" aria-label="Chọn dấu hóa cho nốt">
            {NOTE_ACCIDENTALS.map((a) => {
              const active = selNote !== null && selNote.p !== null && selNote.acc === a.kind
              return (
                <button
                  key={a.kind}
                  type="button"
                  className="nt-icon-tile nt-acc-tile nt-acc-btn"
                  data-acc-kind={a.kind}
                  data-tip={a.tip}
                  data-tip-align={a.colAlign}
                  aria-label={`Dấu ${a.label.toLowerCase()} (${a.glyph})`}
                  aria-pressed={active}
                  data-active={active ? 'true' : undefined}
                  onPointerDown={(e) =>
                    startModifierPress(
                      e,
                      { kind: 'accidental', accidental: a.kind },
                      `${a.glyph} ${a.label}`,
                      () => handleToggleAccidental(a.kind),
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleToggleAccidental(a.kind)
                    }
                  }}
                >
                  <EngravedAccidentalSvg kind={a.kind} />
                  <span className="nt-tile-name" aria-hidden="true">
                    {a.label}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Scope 4: BIẾN ĐỔI & TẨY — 2 flush 50% drag modifiers + 1 full-width rose eraser toggle bar */}
        <section className="jigsaw-section" aria-label="Biến đổi nốt và tẩy">
          <span className="jigsaw-sec-label">BIẾN ĐỔI &amp; TẨY</span>
          <div className="nt-mod-grid" role="group" aria-label="Chấm dôi, dấu nối và tẩy nốt">
            <button
              type="button"
              className="nt-icon-tile nt-tile-wide nt-mod-dot dot-chip"
              aria-pressed={!eraseMode && tool.dot}
              data-active={!eraseMode && tool.dot ? 'true' : undefined}
              data-tip="Chấm dôi · Kéo vào nốt"
              data-tip-align="left"
              aria-label="Chấm dôi"
              onPointerDown={(e) =>
                startModifierPress(
                  e,
                  { kind: 'modifier', modifier: 'dot' },
                  'Chấm dôi •',
                  handleTapDot,
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleTapDot()
                }
              }}
            >
              <DotGlyphSvg />
              <span className="nt-tile-name" aria-hidden="true">
                Chấm dôi
              </span>
            </button>

            <button
              type="button"
              className="nt-icon-tile nt-tile-wide nt-mod-tie"
              aria-label="Dấu nối"
              data-active={selNote?.tie ? 'true' : undefined}
              data-tip="Dấu nối · Kéo vào nốt"
              data-tip-align="right"
              onPointerDown={(e) =>
                startModifierPress(
                  e,
                  { kind: 'modifier', modifier: 'tie' },
                  'Dấu nối ⌒',
                  handleTapTie,
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleTapTie()
                }
              }}
            >
              <TieArcSvg />
              <span className="nt-tile-name" aria-hidden="true">
                Dấu nối
              </span>
            </button>

            <button
              type="button"
              className="nt-icon-tile nt-erase-bar nt-mod-erase"
              aria-pressed={eraseMode}
              data-active={eraseMode ? 'true' : undefined}
              data-tip="Tẩy nốt · Chạm lên nốt để xoá"
              data-tip-align="center"
              aria-label="Tẩy nốt"
              onClick={() => {
                setDecorTool({ mode: 'off' })
                setEraseMode(!eraseMode)
              }}
            >
              <EraserSvg />
              <span className="nt-erase-label">Tẩy nốt &amp; dấu lặng</span>
              <span className="nt-erase-state" aria-hidden="true">
                {eraseMode ? 'Đang bật' : 'Xoá'}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
