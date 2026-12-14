import type { AccidentalKind } from '@vonhac/contracts'
import { PRESETS } from '@vonhac/core'
import { useState } from 'react'
import { useEditor } from '@/entities/score'
import { Icon, NoteGlyph, valueName } from '@/shared/ui'
import {
  canTie,
  deleteSelected,
  hearSelected,
  pitchBy,
  selectedNote,
  setValue,
  toggleNoteAccidental,
  toggleTieSelected,
} from './edit'

const ACC_BTNS: readonly { kind: AccidentalKind; glyph: string; label: string }[] = [
  { kind: 'sharp', glyph: '♯', label: 'Dấu thăng' },
  { kind: 'flat', glyph: '♭', label: 'Dấu giáng' },
  { kind: 'natural', glyph: '♮', label: 'Dấu bình' },
]

/**
 * The small handle next to the selected note: Nghe · value · up/down · tie · delete. Positioned by
 * the score view (`left`/`top` in px of its overlay, the handle centres itself above that point).
 */
export function NoteHandle({
  left,
  top,
  below,
  valuesBelow = false,
}: {
  left: number
  top: number
  below: boolean
  valuesBelow?: boolean
}) {
  const selection = useEditor((s) => s.selection)
  useEditor((s) => s.score)
  const [values, setValues] = useState(false)
  const preset = useEditor((s) => s.score.preset)
  if (!selection) return null
  const note = selectedNote()
  const isHit = selection.kind === 'hit'
  const rest = note?.p === null
  const allowed = rest ? PRESETS[preset].restValues : PRESETS[preset].noteValues
  return (
    <div
      className="note-handle"
      data-below={below ? 'true' : 'false'}
      data-values-below={valuesBelow ? 'true' : 'false'}
      style={{ transform: `translate(${left}px, ${top}px)` }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="note-handle-bar" role="toolbar" aria-label="Nốt đang chọn">
        {note && !rest && (
          <button type="button" className="hbtn" onClick={hearSelected} aria-label="Nghe">
            <Icon name="nghe" size={30} />
          </button>
        )}
        {note && (
          <button
            type="button"
            className="hbtn"
            aria-label="Trường độ"
            aria-expanded={values}
            data-active={values ? 'true' : 'false'}
            onClick={() => setValues((v) => !v)}
          >
            <NoteGlyph d={note.d} rest={rest} size={28} />
          </button>
        )}
        {note && !rest && (
          <>
            <button type="button" className="hbtn" onClick={() => pitchBy(1)} aria-label="Lên">
              <Icon name="len" size={30} />
            </button>
            <button type="button" className="hbtn" onClick={() => pitchBy(-1)} aria-label="Xuống">
              <Icon name="xuong" size={30} />
            </button>
            {ACC_BTNS.map((a) => (
              <button
                key={a.kind}
                type="button"
                className="hbtn hbtn-acc"
                aria-label={a.label}
                aria-pressed={note.acc === a.kind}
                data-active={note.acc === a.kind ? 'true' : 'false'}
                title={a.label}
                onClick={() => toggleNoteAccidental(a.kind)}
              >
                {a.glyph}
              </button>
            ))}
          </>
        )}
        {note && canTie() && (
          <button
            type="button"
            className="hbtn hbtn-word"
            data-active={note.tie ? 'true' : 'false'}
            onClick={toggleTieSelected}
            aria-label="Nối"
          >
            <svg viewBox="0 0 40 20" width={34} height={18} aria-hidden="true">
              <path
                d="M4 6c8 12 24 12 32 0"
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
        <button
          type="button"
          className="hbtn hbtn-danger"
          onClick={deleteSelected}
          aria-label="Xoá"
        >
          <Icon name="xoa" size={30} />
        </button>
      </div>
      {values && note && !isHit && (
        <div className="note-handle-values" role="radiogroup" aria-label="Trường độ">
          {allowed.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={note.d === d}
              aria-label={valueName(d, rest)}
              className="hbtn"
              onClick={() => {
                setValue(d)
                setValues(false)
              }}
            >
              <NoteGlyph d={d} rest={rest} size={26} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
