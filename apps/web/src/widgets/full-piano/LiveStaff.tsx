import {
  G_CLEF,
  isBlackKey,
  noteColor,
  noteInk,
  noteNameWithOctave,
  type StaffGeometry,
  stepToY,
} from '@vonhac/core'
import type { CSSProperties } from 'react'
import { type FullLabelMode, midiToStaffNote, type StaffNoteVisual } from './keyboardMap'

export interface LiveNoteRecord {
  readonly midi: number
  readonly seq: number
}

export interface LiveStaffProps {
  activeMidis: readonly number[]
  lastNote: LiveNoteRecord | null
  recentNotes?: readonly LiveNoteRecord[]
  onClearRecent?: () => void
  labelMode: FullLabelMode
  emptyPrompt?: string
}

const STAFF: StaffGeometry = {
  bottomLineY: 108,
  lineGap: 14,
}
const SOLFEGE_Y = STAFF.bottomLineY + 56
const STEM_LEN = 54
const SOLFEGE_INK: Record<number, string> = {
  0: '#c62828', // Đô
  2: '#d46b00', // Rê
  4: '#946d00', // Mi
  5: '#2e7d32', // Pha
  7: '#007c91', // Son
  9: '#1565c0', // La
  11: '#7b1fa2', // Si
}
const LINE_STEPS = [0, 2, 4, 6, 8] as const
const STAFF_LEFT = 22
const STAFF_RIGHT = 538
const CLEF_X = 34
const CLEF_Y = stepToY(2, STAFF)
const CLEF_SCALE = (4 * STAFF.lineGap) / 1000
const FIRST_NOTE_X = 136
const NOTE_STEP_X = 72
const GHOST_X = 304

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M3.2 4.5h9.6M6.2 4.5V3.1a.9.9 0 0 1 .9-.9h1.8a.9.9 0 0 1 .9.9v1.4M4.6 4.5l.6 8.3a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.6-8.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function badgeColors(midi: number): { bg: string; ink: string } {
  const base = isBlackKey(midi) ? midi - 1 : midi
  return {
    bg: noteColor(base) ?? '#e53935',
    ink: noteInk(base),
  }
}

interface RenderedStaffEntry {
  key: string
  note: StaffNoteVisual
  isLatest: boolean
  isHeld: boolean
}

export function LiveStaff({
  activeMidis,
  lastNote,
  recentNotes,
  onClearRecent,
  labelMode,
  emptyPrompt = 'Chạm phím đàn cầu vồng',
}: LiveStaffProps) {
  const activeSet = new Set(activeMidis)
  const activeVisuals = activeMidis
    .map(midiToStaffNote)
    .filter((n): n is StaffNoteVisual => n !== null)
    .sort((a, b) => a.midi - b.midi)

  let entries: RenderedStaffEntry[] = []
  if (recentNotes && recentNotes.length > 0) {
    const trimmed = recentNotes.slice(-6)
    entries = trimmed
      .map((rec, idx) => {
        const visual = midiToStaffNote(rec.midi)
        if (!visual) return null
        return {
          key: `rec-${rec.seq}`,
          note: visual,
          isLatest: idx === trimmed.length - 1,
          isHeld: activeSet.has(rec.midi),
        }
      })
      .filter((e): e is RenderedStaffEntry => e !== null)
  } else if (activeVisuals.length > 0) {
    entries = activeVisuals.map((visual, idx) => ({
      key: `act-${visual.midi}`,
      note: visual,
      isLatest: idx === activeVisuals.length - 1,
      isHeld: true,
    }))
  } else if (lastNote) {
    const resting = midiToStaffNote(lastNote.midi)
    if (resting) {
      entries = [
        {
          key: `last-${lastNote.seq}`,
          note: resting,
          isLatest: true,
          isHeld: false,
        },
      ]
    }
  }

  const latestMidi = entries.at(-1)?.note.midi ?? lastNote?.midi ?? null
  const hasNotes = entries.length > 0
  const pillStyle =
    latestMidi !== null
      ? ({
          ['--live-accent' as string]: badgeColors(latestMidi).bg,
        } as CSSProperties)
      : undefined

  return (
    <section className="fp-stage fp-staff-card" aria-label="Khuông nhạc trực tiếp">
      <div className="fp-stage-head">
        <div className="fp-stage-head-left">
          <span className="fp-stage-dot" aria-hidden="true" />
          <span className="fp-stage-title">Khuông nhạc trực tiếp</span>
          {latestMidi !== null && (
            <span
              key={lastNote ? `pill-${lastNote.seq}` : `pill-${latestMidi}`}
              className="fp-stage-live-pill"
              style={pillStyle}
              aria-live="polite"
            >
              Vừa gõ: {noteNameWithOctave(latestMidi, labelMode)}
            </span>
          )}
          {activeVisuals.length > 1 && (
            <div className="fp-chord-row" role="group" aria-label="Hợp âm đang bấm">
              {activeVisuals.map((n) => (
                <span
                  key={n.midi}
                  className="fp-chord-chip"
                  style={
                    {
                      ['--chip-bg' as string]: n.color,
                      ['--chip-ink' as string]: n.ink,
                    } as CSSProperties
                  }
                >
                  {noteNameWithOctave(n.midi, labelMode)}
                </span>
              ))}
            </div>
          )}
        </div>

        {onClearRecent && (
          <button
            type="button"
            className="fp-stage-clear-btn"
            aria-label="Xoá các nốt vừa gõ"
            disabled={!hasNotes}
            onClick={onClearRecent}
          >
            <TrashIcon />
            <span>Xoá</span>
          </button>
        )}
      </div>

      <div className="fp-staff-wrap">
        <svg
          className="fp-staff-svg"
          viewBox="0 0 560 202"
          role="img"
          aria-label={
            latestMidi !== null
              ? `Khuông nhạc đang hiển thị nốt ${noteNameWithOctave(latestMidi, 'solfege')}`
              : 'Khuông nhạc khóa Son chờ bạn bấm phím'
          }
        >
          {/* 5 engraved treble staff lines */}
          {LINE_STEPS.map((step) => {
            const y = stepToY(step, STAFF)
            return (
              <line
                key={step}
                className="fp-staff-line"
                x1={STAFF_LEFT}
                x2={STAFF_RIGHT}
                y1={y}
                y2={y}
              />
            )
          })}

          {/* Opening & double closing barlines */}
          <line
            className="fp-barline"
            x1={STAFF_LEFT}
            x2={STAFF_LEFT}
            y1={stepToY(8, STAFF)}
            y2={stepToY(0, STAFF)}
          />
          <line
            className="fp-barline"
            x1={STAFF_RIGHT - 5}
            x2={STAFF_RIGHT - 5}
            y1={stepToY(8, STAFF)}
            y2={stepToY(0, STAFF)}
          />
          <line
            className="fp-barline-thick"
            x1={STAFF_RIGHT}
            x2={STAFF_RIGHT}
            y1={stepToY(8, STAFF)}
            y2={stepToY(0, STAFF)}
          />

          {/* Engraved Bravura G Clef */}
          <path
            className="fp-clef"
            d={G_CLEF}
            transform={`translate(${CLEF_X}, ${CLEF_Y}) scale(${CLEF_SCALE})`}
          />

          {/* Gentle Middle-C silhouette before first press */}
          {!hasNotes && (
            <g className="fp-ghost-note">
              <line
                className="fp-ledger"
                x1={GHOST_X - 18}
                x2={GHOST_X + 18}
                y1={stepToY(-2, STAFF)}
                y2={stepToY(-2, STAFF)}
              />
              <ellipse
                cx={GHOST_X}
                cy={stepToY(-2, STAFF)}
                rx={10.5}
                ry={7.6}
                transform={`rotate(-18 ${GHOST_X} ${stepToY(-2, STAFF)})`}
              />
            </g>
          )}

          {/* Up to 6 recent played rainbow notes with tall graceful stems */}
          {entries.map((entry, idx) => {
            const { note, isLatest, isHeld } = entry
            const x = FIRST_NOTE_X + idx * NOTE_STEP_X
            const y = stepToY(note.step, STAFF)
            const stemX = note.stemUp ? x + 9.4 : x - 9.4
            const stemY2 = note.stemUp ? y - STEM_LEN : y + STEM_LEN
            const labelY = Math.min(194, Math.max(SOLFEGE_Y, y + 26))
            const ink =
              SOLFEGE_INK[(isBlackKey(note.midi) ? note.midi - 1 : note.midi) % 12] ?? '#2b221c'

            return (
              <g
                key={entry.key}
                className="fp-note"
                data-latest={isLatest ? 'true' : undefined}
                data-held={isHeld ? 'true' : undefined}
              >
                {/* Warm spotlight column on the most recent played note */}
                {isLatest && (
                  <rect
                    className="fp-note-spotlight"
                    x={x - 24}
                    y={24}
                    width={48}
                    height={162}
                    rx={12}
                  />
                )}

                {/* Ledger lines */}
                {note.ledgers.map((ls) => {
                  const ly = stepToY(ls, STAFF)
                  return (
                    <line key={ls} className="fp-ledger" x1={x - 18} x2={x + 18} y1={ly} y2={ly} />
                  )
                })}

                {/* Golden ring halo + joyful ripple burst on latest/active note */}
                {(isLatest || isHeld) && (
                  <>
                    <circle className="fp-note-ripple" cx={x} cy={y} r={16.5} />
                    <circle className="fp-note-ring" cx={x} cy={y} r={16.5} />
                  </>
                )}

                {note.accidental && (
                  <text className="fp-accidental" x={x - 21} y={y + 6} fill={ink}>
                    ♯
                  </text>
                )}

                {/* Tall graceful stem */}
                <line className="fp-stem" x1={stemX} x2={stemX} y1={y} y2={stemY2} />

                {/* Plump rainbow notehead + subtle glossy highlight */}
                <g className="fp-note-head-pop">
                  <ellipse
                    className="fp-head"
                    cx={x}
                    cy={y}
                    rx={10.6}
                    ry={7.8}
                    fill={note.color}
                    transform={`rotate(-18 ${x} ${y})`}
                  />
                  <ellipse
                    className="fp-head-shine"
                    cx={x - 2.6}
                    cy={y - 2.4}
                    rx={3.6}
                    ry={1.7}
                    transform={`rotate(-18 ${x - 2.6} ${y - 2.4})`}
                  />
                </g>

                {/* Clear color-coded Vietnamese solfège / letter label cleanly below the staff */}
                <text className="fp-solfege-below" x={x} y={labelY} fill={ink}>
                  {labelMode === 'letter' ? note.letter : note.solfege}
                </text>
              </g>
            )
          })}
        </svg>

        {!hasNotes && (
          <div className="fp-staff-empty-hint" aria-live="polite">
            <strong>{emptyPrompt}</strong>
            <span> · hoặc bấm phím A S D F G H J K</span>
          </div>
        )}
      </div>
    </section>
  )
}
