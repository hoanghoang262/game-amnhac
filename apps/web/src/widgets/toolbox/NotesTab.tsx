import type { AccidentalKind, KeySig } from '@vonhac/contracts'
import { setKey, setNoteAccidentalOnTrack, setShowHandSigns, setShowNoteNames } from '@vonhac/core'
import { type PointerEvent as ReactPointerEvent, useState } from 'react'
import { apply, commit, getEditor, setEraseMode, setTool, useEditor } from '@/entities/score'
import { setDecorTool } from '@/features/canvas-decor'
import { hearSelected, selectedNote, toggleTieSelected } from '@/features/edit-note'
import { beginDockPress, type DragKind } from '@/features/place-note'
import { audio } from '@/shared/audio'
import { showToast } from '@/shared/lib/toast'
import { NoteGlyph, valueName } from '@/shared/ui'

interface NoteCardSpec {
  base: number
  short: string
  ariaName: string
  sub: string
  color: string
}

const TOP_NOTE_CARDS: readonly NoteCardSpec[] = [
  { base: 16, short: 'Tròn', ariaName: 'Nốt tròn (4 phách)', sub: '4 phách', color: '#ef4444' },
  { base: 8, short: 'Trắng', ariaName: 'Nốt trắng (2 phách)', sub: '2 phách', color: '#ea580c' },
  { base: 4, short: 'Đen', ariaName: 'Nốt đen (1 phách)', sub: '1 phách', color: '#15803d' },
]

const SUB_NOTE_CARDS: readonly NoteCardSpec[] = [
  { base: 2, short: 'Đơn', ariaName: 'Móc đơn (½ phách)', sub: '½ phách', color: '#0369a1' },
  { base: 1, short: 'Kép', ariaName: 'Móc kép (¼ phách)', sub: '¼ phách', color: '#1d4ed8' },
]

const REST_CARDS: readonly { base: number; short: string; label: string }[] = [
  { base: 16, short: 'Tròn', label: 'Lặng tròn' },
  { base: 8, short: 'Trắng', label: 'Lặng trắng' },
  { base: 4, short: 'Đen', label: 'Lặng đen' },
  { base: 2, short: 'Đơn', label: 'Lặng đơn' },
  { base: 1, short: 'Kép', label: 'Lặng kép' },
]

const KEY_SIGS: readonly { key: KeySig; badge: string; title: string }[] = [
  { key: 'C', badge: 'Không dấu', title: 'Đô trưởng (không dấu hóa)' },
  { key: 'G', badge: '1♯', title: 'Son trưởng (1 dấu thăng Fa♯)' },
  { key: 'F', badge: '1♭', title: 'Pha trưởng (1 dấu giáng Si♭)' },
  { key: 'D', badge: '2♯', title: 'Rê trưởng (2 dấu thăng Fa♯ Đô♯)' },
]

const NOTE_ACCIDENTALS: readonly { kind: AccidentalKind; glyph: string; label: string }[] = [
  { kind: 'sharp', glyph: '♯', label: 'Thăng' },
  { kind: 'flat', glyph: '♭', label: 'Giáng' },
  { kind: 'natural', glyph: '♮', label: 'Bình' },
]

function DragGripSvg() {
  return (
    <svg
      className="nt-row-grip"
      width="10"
      height="14"
      viewBox="0 0 10 14"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="2.5" cy="2.5" r="1.3" />
      <circle cx="7.5" cy="2.5" r="1.3" />
      <circle cx="2.5" cy="7" r="1.3" />
      <circle cx="7.5" cy="7" r="1.3" />
      <circle cx="2.5" cy="11.5" r="1.3" />
      <circle cx="7.5" cy="11.5" r="1.3" />
    </svg>
  )
}

function DotRowIconSvg() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12.5 5v10.2" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse
        cx="9"
        cy="16"
        rx="3.7"
        ry="2.6"
        transform="rotate(-22 9 16)"
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth="1.2"
      />
      <circle cx="17.5" cy="15.5" r="2.6" fill="#d97706" />
    </svg>
  )
}

function TieRowIconSvg() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="7" cy="10" r="2.6" fill="#0284c7" />
      <circle cx="17" cy="10" r="2.6" fill="#0284c7" />
      <path
        d="M5.5 14.2C9 18.8 15 18.8 18.5 14.2"
        stroke="#0284c7"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

function EraserRowIconSvg() {
  return (
    <svg width="20" height="20" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <g transform="rotate(-28 18 18)">
        <rect
          x="6"
          y="11"
          width="13"
          height="14"
          rx="3"
          fill="#f43f5e"
          stroke="#be123c"
          strokeWidth="2"
        />
        <rect
          x="18"
          y="11"
          width="12"
          height="14"
          rx="3"
          fill="#60a5fa"
          stroke="#1d4ed8"
          strokeWidth="2"
        />
        <rect x="17" y="11" width="3" height="14" fill="#ffffff" />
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
 * Option A Drawer 2 ("Nốt nhạc") — Exact Canva-clean layout matching `sidebar-opt-A-clean-4rail.png`:
 * - `HÌNH NỐT`: 3 top cards (`Tròn · Trắng · Đen`) + 2 wide bottom cards (`Đơn · Kép`)
 * - `DẤU LẶNG`: 1 crisp 5-icon horizontal strip (`Tròn · Trắng · Đen · Đơn · Kép`)
 * - `KÉO VÀO NỐT & TẨY`: 3 spacious white rows (`Chấm dôi • ⋮⋮`, `Dấu nối ⌒ ⋮⋮`, `Tẩy nốt [Xóa]`)
 * - Collapsible `▸ Dấu thăng / giáng (♯ / ♭)` (`Không dấu · 1♯ · 1♭ · 2♯`)
 * - Pinned bottom row: `Tên Đô Rê Mi [BẬT / TẮT]`.
 */
export function NotesTab() {
  const score = useEditor((s) => s.score)
  const tool = useEditor((s) => s.tool)
  const eraseMode = useEditor((s) => s.eraseMode)
  const selection = useEditor((s) => s.selection)
  const [keyOpen, setKeyOpen] = useState(false)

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
        {/* Section 1: HÌNH NỐT (3 top cards + 2 wide bottom cards) */}
        <section className="jigsaw-section" aria-label="Hình nốt nhạc">
          <span className="jigsaw-sec-label">HÌNH NỐT</span>
          <div className="nt-notes-group" role="radiogroup" aria-label="Chọn hình nốt nhạc">
            <div className="nt-grid-3">
              {TOP_NOTE_CARDS.map((card) => {
                const active = !eraseMode && !tool.rest && tool.base === card.base
                const label = valueName(card.base, false)
                return (
                  <button
                    key={card.base}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={card.ariaName}
                    title={`Kéo vào khuông hoặc bấm để chọn ${card.ariaName}`}
                    className="nt-card nt-card-tall value-chip"
                    data-note-base={card.base}
                    data-active={active ? 'true' : undefined}
                    onPointerDown={(e) => startValuePress(e, card.base, false, label)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        pickNoteValue(card.base, false)
                      }
                    }}
                  >
                    <span className="nt-glyph">
                      <NoteGlyph d={card.base} rest={false} size={24} color={card.color} />
                    </span>
                    <span className="nt-title">{card.short}</span>
                    <span className="nt-sub">{card.sub}</span>
                  </button>
                )
              })}
            </div>
            <div className="nt-grid-2">
              {SUB_NOTE_CARDS.map((card) => {
                const active = !eraseMode && !tool.rest && tool.base === card.base
                const label = valueName(card.base, false)
                return (
                  <button
                    key={card.base}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={card.ariaName}
                    title={`Kéo vào khuông hoặc bấm để chọn ${card.ariaName}`}
                    className="nt-card nt-card-wide value-chip"
                    data-note-base={card.base}
                    data-active={active ? 'true' : undefined}
                    onPointerDown={(e) => startValuePress(e, card.base, false, label)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        pickNoteValue(card.base, false)
                      }
                    }}
                  >
                    <span className="nt-glyph-sm">
                      <NoteGlyph d={card.base} rest={false} size={22} color={card.color} />
                    </span>
                    <span className="nt-meta-col">
                      <span className="nt-title">{card.short}</span>
                      <span className="nt-sub">{card.sub}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* Section 2: DẤU LẶNG (1 clean 5-icon horizontal strip) */}
        <section className="jigsaw-section" aria-label="Dấu lặng">
          <div className="tbx-sec-head-row">
            <span className="jigsaw-sec-label">DẤU LẶNG</span>
            <button
              type="button"
              className="nt-rest-toggle-pill"
              aria-label="Dấu lặng"
              aria-pressed={!eraseMode && tool.rest}
              title="Bật/tắt chế độ viết dấu lặng theo trường độ đang chọn"
              onClick={() => {
                setDecorTool({ mode: 'off' })
                setTool({ rest: !tool.rest })
              }}
            >
              {!eraseMode && tool.rest ? 'Đang nghỉ' : 'Nghỉ'}
            </button>
          </div>
          <div className="nt-rest-strip" role="radiogroup" aria-label="Chọn dấu lặng">
            {REST_CARDS.map((rc) => {
              const active = !eraseMode && tool.rest && tool.base === rc.base
              return (
                <button
                  key={rc.base}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={rc.label}
                  title={`Kéo vào khuông hoặc bấm để chọn ${rc.label}`}
                  className="nt-rest-btn value-chip"
                  data-active={active ? 'true' : undefined}
                  onPointerDown={(e) => startValuePress(e, rc.base, true, rc.label)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      pickNoteValue(rc.base, true)
                    }
                  }}
                >
                  <NoteGlyph d={rc.base} rest={true} size={18} color="#7c3aed" />
                  <span className="nt-rest-lbl">{rc.short}</span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Section 3: KÉO VÀO NỐT & TẨY (3 clean rows) */}
        <section className="jigsaw-section" aria-label="Kéo vào nốt và tẩy">
          <span className="jigsaw-sec-label">KÉO VÀO NỐT &amp; TẨY</span>
          <div className="nt-action-list">
            <button
              type="button"
              className="nt-row-btn dot-chip"
              aria-pressed={!eraseMode && tool.dot}
              data-active={!eraseMode && tool.dot ? 'true' : undefined}
              aria-label="Chấm dôi"
              title="Kéo thả lên bất kỳ nốt nào để thêm/bỏ chấm dôi, hoặc bấm bật cho nốt mới"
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
              <span className="nt-row-left">
                <DotRowIconSvg />
                <span className="nt-row-label">Chấm dôi •</span>
              </span>
              <DragGripSvg />
            </button>

            <button
              type="button"
              className="nt-row-btn"
              aria-label="Dấu nối"
              data-active={selNote?.tie ? 'true' : undefined}
              title="Kéo thả lên 1 nốt để nối với nốt cùng cao độ kế tiếp"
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
              <span className="nt-row-left">
                <TieRowIconSvg />
                <span className="nt-row-label">Dấu nối ⌒</span>
              </span>
              <DragGripSvg />
            </button>

            <button
              type="button"
              className="nt-row-btn nt-row-erase"
              aria-pressed={eraseMode}
              data-active={eraseMode ? 'true' : undefined}
              aria-label="Tẩy nốt"
              title="Chạm lên nốt để xoá"
              onClick={() => {
                setDecorTool({ mode: 'off' })
                setEraseMode(!eraseMode)
              }}
            >
              <span className="nt-row-left">
                <EraserRowIconSvg />
                <span className="nt-row-label">Tẩy nốt</span>
              </span>
              <span className="nt-erase-tag">Xóa</span>
            </button>
          </div>
        </section>

        {/* Draggable & Tappable Note Accidental Modifier Row (♯ / ♭ / ♮) */}
        <section className="jigsaw-section" aria-label="Dấu hóa cho nốt">
          <span className="jigsaw-sec-label">DẤU HÓA NỐT (KÉO THẢ ♯ · ♭ · ♮)</span>
          <div className="nt-acc-row" role="group" aria-label="Đặt dấu hóa nốt">
            {NOTE_ACCIDENTALS.map((a) => {
              const active = selNote !== null && selNote.p !== null && selNote.acc === a.kind
              return (
                <button
                  key={a.kind}
                  type="button"
                  className="nt-acc-btn"
                  data-acc-kind={a.kind}
                  aria-label={`Dấu ${a.label.toLowerCase()} (${a.glyph})`}
                  aria-pressed={active}
                  data-active={active ? 'true' : undefined}
                  title={`Kéo thả trực tiếp vào nốt trên khuông hoặc bấm để đặt dấu ${a.label.toLowerCase()}`}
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
                  <span className="nt-acc-glyph" aria-hidden="true">
                    {a.glyph}
                  </span>
                  <span className="nt-acc-lbl">{a.label}</span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Collapsible Dấu thăng / giáng (♯ / ♭) */}
        <section className="nt-key-collapse" aria-label="Dấu thăng giáng">
          <button
            type="button"
            className="nt-key-toggle"
            aria-expanded={keyOpen}
            onClick={() => setKeyOpen((o) => !o)}
          >
            <span
              className="nt-key-arrow"
              data-open={keyOpen ? 'true' : 'false'}
              aria-hidden="true"
            >
              ▸
            </span>
            <span>Dấu thăng / giáng</span>
          </button>

          {keyOpen && (
            <div
              className="jigsaw-key-row nt-key-grid"
              role="radiogroup"
              aria-label="Chọn dấu thăng giáng"
            >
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
                      showToast(`Dấu thăng / giáng: ${ks.title}`, 1600)
                    }}
                  >
                    {ks.badge}
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Pinned Bottom SGK Teaching Toggles: Kí hiệu bàn tay & Tên Đô Rê Mi */}
      <div className="nt-footer-pin">
        <button
          type="button"
          className="jigsaw-solfege-row"
          role="switch"
          aria-checked={Boolean(score.showHandSigns)}
          onClick={() => commit(setShowHandSigns(getEditor().score, !score.showHandSigns))}
        >
          <span className="jigsaw-solfege-label">Kí hiệu bàn tay</span>
          <span className="jigsaw-solfege-pill" data-on={score.showHandSigns ? 'true' : 'false'}>
            <span className="jigsaw-solfege-state">{score.showHandSigns ? 'BẬT' : 'TẮT'}</span>
            <span className="jigsaw-solfege-knob" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          className="jigsaw-solfege-row"
          role="switch"
          aria-checked={score.showNoteNames}
          onClick={() => commit(setShowNoteNames(getEditor().score, !score.showNoteNames))}
        >
          <span className="jigsaw-solfege-label">Tên Đô Rê Mi</span>
          <span className="jigsaw-solfege-pill" data-on={score.showNoteNames ? 'true' : 'false'}>
            <span className="jigsaw-solfege-state">{score.showNoteNames ? 'BẬT' : 'TẮT'}</span>
            <span className="jigsaw-solfege-knob" aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>
  )
}
