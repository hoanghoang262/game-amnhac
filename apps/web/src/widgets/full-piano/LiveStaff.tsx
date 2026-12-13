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
import { Icon } from '@/shared/ui'
import { type FullLabelMode, midiToStaffNote, type StaffNoteVisual } from './keyboardMap'

export interface LiveStaffProps {
  activeMidis: readonly number[]
  lastNote: { midi: number; seq: number } | null
  labelMode: FullLabelMode
  emptyPrompt?: string
}

const STAFF: StaffGeometry = {
  bottomLineY: 104,
  lineGap: 15,
}
const SOLFEGE_Y = STAFF.bottomLineY + 52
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
const STAFF_RIGHT = 438
const CLEF_X = 32
const CLEF_Y = stepToY(2, STAFF)
const CLEF_SCALE = (4 * STAFF.lineGap) / 1000
const CENTER_X = 258
const NOTE_SPACING = 54

function badgeColors(midi: number): { bg: string; ink: string } {
  const base = isBlackKey(midi) ? midi - 1 : midi
  return {
    bg: noteColor(base) ?? '#e53935',
    ink: noteInk(base),
  }
}

export function LiveStaff({
  activeMidis,
  lastNote,
  labelMode,
  emptyPrompt = 'Chạm phím đàn cầu vồng',
}: LiveStaffProps) {
  const activeVisuals = activeMidis
    .map(midiToStaffNote)
    .filter((n): n is StaffNoteVisual => n !== null)
    .sort((a, b) => a.midi - b.midi)

  const restingVisual =
    activeVisuals.length === 0 && lastNote ? midiToStaffNote(lastNote.midi) : null

  const notesToDraw =
    activeVisuals.length > 0 ? activeVisuals : restingVisual ? [restingVisual] : []
  const isResting = activeVisuals.length === 0 && restingVisual !== null

  const bubbleMidi = lastNote?.midi ?? null
  const bubbleStyle =
    bubbleMidi !== null
      ? ({
          ['--bubble-bg' as string]: badgeColors(bubbleMidi).bg,
          ['--bubble-ink' as string]: badgeColors(bubbleMidi).ink,
        } as CSSProperties)
      : undefined

  return (
    <section className="fp-stage" aria-label="Khuông nhạc trực tiếp">
      <div className="fp-staff-wrap">
        <svg
          className="fp-staff-svg"
          viewBox="0 0 460 192"
          role="img"
          aria-label={
            bubbleMidi !== null
              ? `Khuông nhạc đang hiển thị nốt ${noteNameWithOctave(bubbleMidi, 'solfege')}`
              : 'Khuông nhạc khóa Son chờ bạn bấm phím'
          }
        >
          {/* 5 staff lines */}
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

          {/* Opening and closing barlines */}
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
          {notesToDraw.length === 0 && (
            <g className="fp-ghost-note">
              <line
                className="fp-ledger"
                x1={CENTER_X - 18}
                x2={CENTER_X + 18}
                y1={stepToY(-2, STAFF)}
                y2={stepToY(-2, STAFF)}
              />
              <ellipse
                cx={CENTER_X}
                cy={stepToY(-2, STAFF)}
                rx={10.5}
                ry={7.6}
                transform={`rotate(-18 ${CENTER_X} ${stepToY(-2, STAFF)})`}
              />
            </g>
          )}

          {/* Live pressed (or gently resting) rainbow noteheads */}
          {notesToDraw.map((note, idx) => {
            const offset = (idx - (notesToDraw.length - 1) / 2) * NOTE_SPACING
            const x = Math.max(118, Math.min(404, CENTER_X + offset))
            const y = stepToY(note.step, STAFF)
            const stemX = note.stemUp ? x + 9.4 : x - 9.4
            const stemY2 = note.stemUp ? y - 42 : y + 42

            return (
              <g key={note.midi} className="fp-note" data-resting={isResting ? 'true' : 'false'}>
                {note.ledgers.map((ls) => {
                  const ly = stepToY(ls, STAFF)
                  return (
                    <line key={ls} className="fp-ledger" x1={x - 18} x2={x + 18} y1={ly} y2={ly} />
                  )
                })}

                {!isResting && (
                  <circle className="fp-note-halo" cx={x} cy={y} r={17} fill={note.color} />
                )}

                {note.accidental && (
                  <text className="fp-accidental" x={x - 21} y={y + 6} fill={note.color}>
                    ♯
                  </text>
                )}

                <line
                  className="fp-stem"
                  x1={stemX}
                  x2={stemX}
                  y1={y}
                  y2={stemY2}
                  stroke={note.color}
                />

                {/* Pure engraved musical notehead — zero text inside the oval! */}
                <ellipse
                  className="fp-head"
                  cx={x}
                  cy={y}
                  rx={10.5}
                  ry={7.8}
                  fill={note.color}
                  transform={`rotate(-18 ${x} ${y})`}
                />

                {/* Smooth color-coded solfège/letter label cleanly BELOW the staff */}
                <text
                  className="fp-solfege-below"
                  x={x}
                  y={Math.min(186, Math.max(SOLFEGE_Y, y + 22))}
                  fill={
                    SOLFEGE_INK[(isBlackKey(note.midi) ? note.midi - 1 : note.midi) % 12] ??
                    '#2b221c'
                  }
                >
                  {labelMode === 'letter' ? note.letter : note.solfege}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="fp-bubble-panel" aria-live="polite">
        {bubbleMidi !== null && lastNote ? (
          <>
            <div key={lastNote.seq} className="fp-bubble" style={bubbleStyle}>
              <span className="fp-bubble-main">{noteNameWithOctave(bubbleMidi, labelMode)}</span>
              <span className="fp-bubble-sub">
                {noteNameWithOctave(bubbleMidi, labelMode === 'solfege' ? 'letter' : 'solfege')}
              </span>
            </div>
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
          </>
        ) : (
          <div className="fp-empty-prompt">
            <span className="fp-empty-icon" aria-hidden="true">
              <Icon name="not-nhac" size={28} />
            </span>
            <strong className="fp-empty-title">{emptyPrompt}</strong>
            <span className="fp-empty-hint">hoặc bấm phím A S D F G H J K</span>
          </div>
        )}
      </div>
    </section>
  )
}
