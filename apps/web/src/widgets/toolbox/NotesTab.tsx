import { setShowNoteNames } from '@vonhac/core'
import { type PointerEvent as ReactPointerEvent, useState } from 'react'
import { commit, getEditor, setEraseMode, setTool, useEditor } from '@/entities/score'
import { setDecorTool } from '@/features/canvas-decor'
import { selectedNote, setPitch } from '@/features/edit-note'
import { beginDockPress } from '@/features/place-note'
import { audio } from '@/shared/audio'
import { trackMelodyInstrument } from '@/shared/lib/bandMeta'
import { NoteGlyph, valueName } from '@/shared/ui'

interface NoteCardSpec {
  base: number
  label: string
  sub: string
  tone: 'coral' | 'orange' | 'emerald' | 'sky'
  color: string
}

const NOTE_CARDS: readonly NoteCardSpec[] = [
  { base: 16, label: 'Nốt tròn', sub: '4 phách', tone: 'coral', color: '#ef4444' },
  { base: 8, label: 'Nốt trắng', sub: '2 phách', tone: 'orange', color: '#f97316' },
  { base: 4, label: 'Nốt đen', sub: '1 phách', tone: 'emerald', color: '#15803d' },
  { base: 2, label: 'Móc đơn', sub: '½ phách', tone: 'sky', color: '#0369a1' },
]

const PITCH_TILES: readonly {
  name: string
  midi: number
  pc: number
  tone: string
  darkText?: boolean
}[] = [
  { name: 'Đô', midi: 60, pc: 0, tone: 'do' },
  { name: 'Rê', midi: 62, pc: 2, tone: 're' },
  { name: 'Mi', midi: 64, pc: 4, tone: 'mi', darkText: true },
  { name: 'Pha', midi: 65, pc: 5, tone: 'pha' },
  { name: 'Son', midi: 67, pc: 7, tone: 'son' },
  { name: 'La', midi: 69, pc: 9, tone: 'la' },
  { name: 'Si', midi: 71, pc: 11, tone: 'si' },
]

function StarBadge() {
  return (
    <span className="jigsaw-star-badge" aria-hidden="true">
      <svg width="11" height="11" viewBox="0 0 20 20" fill="#ffffff" aria-hidden="true">
        <path d="M10 1.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8L10 1.8z" />
      </svg>
    </span>
  )
}

function EraserSvg() {
  return (
    <svg width="32" height="32" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <g transform="rotate(-28 18 18)">
        <rect
          x="6"
          y="11"
          width="13"
          height="14"
          rx="3"
          fill="#f43f5e"
          stroke="#be123c"
          strokeWidth="1.8"
        />
        <rect
          x="18"
          y="11"
          width="12"
          height="14"
          rx="3"
          fill="#60a5fa"
          stroke="#1d4ed8"
          strokeWidth="1.8"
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

/**
 * Tab 2 ("Nốt"): 6 glossy 3D draggable & tappable note shape cards + dotted pill +
 * 7 vibrant rainbow jelly pitch tiles (`Đô Rê Mi Pha Son La Si`) + `Tên Đô Rê Mi` switch.
 */
export function NotesTab() {
  const score = useEditor((s) => s.score)
  const tool = useEditor((s) => s.tool)
  const eraseMode = useEditor((s) => s.eraseMode)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const selection = useEditor((s) => s.selection)
  const [lastPitchPc, setLastPitchPc] = useState<number | null>(null)

  const selNote = selection?.kind === 'note' ? selectedNote() : null
  const activePc = selNote?.p !== null && selNote?.p !== undefined ? selNote.p % 12 : lastPitchPc
  const canDot = tool.base !== 1 && tool.base !== 16

  const pickNoteValue = (base: number, rest = false) => {
    setDecorTool({ mode: 'off' })
    const keepDot = tool.dot && base !== 1 && base !== 16
    setTool({ base, rest, dot: keepDot })
  }

  const startNotePress = (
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
        void audio.unlock()
        audio.noteWith('xylophone', 79, audio.now() + 0.005, 0.08)
      },
    )
  }

  const handleTapPitch = (midi: number, pc: number) => {
    setDecorTool({ mode: 'off' })
    setLastPitchPc(pc)
    const ed = getEditor()
    const inst = trackMelodyInstrument(ed.score, ed.activeMelodyId)
    void audio.unlock()
    audio.noteWith(inst, midi, audio.now() + 0.01, 0.5)
    if (ed.selection?.kind === 'note') {
      setPitch(midi)
    }
  }

  return (
    <div className="tbx-stack tbx-notes-stack">
      <section className="jigsaw-section" aria-label="Hình nốt nhạc">
        <span className="jigsaw-sec-label">HÌNH NỐT NHẠC</span>
        <div className="jigsaw-grid-2" role="radiogroup" aria-label="Chọn hình nốt nhạc">
          {NOTE_CARDS.map((card) => {
            const active = !eraseMode && !tool.rest && tool.base === card.base
            const label = valueName(card.base, false)
            return (
              <button
                key={card.base}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`${card.label} (${card.sub})`}
                title={`Kéo vào khuông hoặc bấm để chọn ${card.label}`}
                className={`jigsaw-tile jigsaw-note-card jigsaw-tone-${card.tone} value-chip`}
                data-active={active ? 'true' : undefined}
                onPointerDown={(e) => startNotePress(e, card.base, false, label)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    pickNoteValue(card.base, false)
                  }
                }}
              >
                {active && <StarBadge />}
                <span className="jigsaw-note-glyph">
                  <NoteGlyph d={card.base} rest={false} size={28} color={card.color} />
                </span>
                <span className="jigsaw-tile-title">{card.label}</span>
                <span className="jigsaw-tile-sub">{card.sub}</span>
              </button>
            )
          })}

          {/* Dấu lặng */}
          <button
            type="button"
            className="jigsaw-tile jigsaw-note-card jigsaw-tone-violet value-chip"
            aria-pressed={!eraseMode && tool.rest}
            data-active={!eraseMode && tool.rest ? 'true' : undefined}
            aria-label="Dấu lặng (Nghỉ)"
            title="Kéo vào khuông hoặc bấm để viết dấu lặng"
            onPointerDown={(e) => {
              const btn = e.currentTarget
              beginDockPress(
                e.nativeEvent,
                { kind: 'value' },
                () => makeNoteGhost(btn, 'Dấu lặng'),
                () => {
                  setDecorTool({ mode: 'off' })
                  setTool({ rest: !tool.rest })
                },
                () => {
                  setDecorTool({ mode: 'off' })
                  setTool({ rest: true })
                },
              )
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setDecorTool({ mode: 'off' })
                setTool({ rest: !tool.rest })
              }
            }}
          >
            {!eraseMode && tool.rest && <StarBadge />}
            <span className="jigsaw-note-glyph">
              <NoteGlyph d={tool.base} rest={true} size={28} color="#7c3aed" />
            </span>
            <span className="jigsaw-tile-title">Dấu lặng</span>
            <span className="jigsaw-tile-sub">Nghỉ</span>
          </button>

          {/* Tẩy nốt */}
          <button
            type="button"
            className="jigsaw-tile jigsaw-note-card jigsaw-tone-rose"
            aria-pressed={eraseMode}
            data-active={eraseMode ? 'true' : undefined}
            aria-label="Tẩy nốt (Xóa)"
            title="Chạm lên nốt để xoá"
            onClick={() => {
              setDecorTool({ mode: 'off' })
              setEraseMode(!eraseMode)
            }}
          >
            {eraseMode && <StarBadge />}
            <span className="jigsaw-note-glyph">
              <EraserSvg />
            </span>
            <span className="jigsaw-tile-title">Tẩy nốt</span>
            <span className="jigsaw-tile-sub">Xóa</span>
          </button>
        </div>

        {/* Subtle Chấm dôi pill toggle */}
        <button
          type="button"
          className="jigsaw-dot-pill dot-chip"
          aria-pressed={!eraseMode && tool.dot}
          disabled={!canDot}
          onClick={() => {
            setDecorTool({ mode: 'off' })
            setTool({ dot: !tool.dot })
          }}
        >
          <span className="jigsaw-dot-bullet" aria-hidden="true" />
          <span>Chấm dôi (+½ phách)</span>
        </button>
      </section>

      {/* 7 Vibrant Rainbow Jelly Pitch Tiles */}
      <section className="jigsaw-section" aria-label="Chọn màu và cao độ nốt">
        <span className="jigsaw-sec-label">CHỌN MÀU / CAO ĐỘ</span>
        <div className="jigsaw-pitch-tray" data-track={activeMelodyId}>
          <div className="jigsaw-pitch-row jigsaw-pitch-row-top">
            {PITCH_TILES.slice(0, 4).map((p) => {
              const active = activePc === p.pc
              return (
                <button
                  key={p.name}
                  type="button"
                  className={`jigsaw-pitch-tile jigsaw-pitch-${p.tone}`}
                  data-active={active ? 'true' : undefined}
                  data-dark-text={p.darkText ? 'true' : undefined}
                  aria-label={`Nốt ${p.name}`}
                  title={
                    selection?.kind === 'note'
                      ? `Đổi nốt đang chọn thành ${p.name}`
                      : `Nghe cao độ ${p.name}`
                  }
                  onClick={() => handleTapPitch(p.midi, p.pc)}
                >
                  {p.name}
                </button>
              )
            })}
          </div>
          <div className="jigsaw-pitch-row jigsaw-pitch-row-bot">
            {PITCH_TILES.slice(4).map((p) => {
              const active = activePc === p.pc
              return (
                <button
                  key={p.name}
                  type="button"
                  className={`jigsaw-pitch-tile jigsaw-pitch-${p.tone}`}
                  data-active={active ? 'true' : undefined}
                  aria-label={`Nốt ${p.name}`}
                  title={
                    selection?.kind === 'note'
                      ? `Đổi nốt đang chọn thành ${p.name}`
                      : `Nghe cao độ ${p.name}`
                  }
                  onClick={() => handleTapPitch(p.midi, p.pc)}
                >
                  {p.name}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Bottom Tên Đô Rê Mi toggle */}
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
  )
}
