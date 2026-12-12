import { useEffect, useRef, useState } from 'react'
import { getEditor } from '@/entities/score'
import { type LyricSlot, stepSlot, writeSyllable, writeWords } from './lyrics'

/**
 * Type a syllable right under its note. Space or "-" moves to the next note, Backspace in an empty
 * box goes back, Enter / Escape / a click elsewhere closes. Pasting a phrase fills the next notes.
 * The score view positions it (`left`, `top`: centre of the syllable, px of its overlay).
 */
export function LyricInput({
  slot,
  left,
  top,
  fontPx,
  onMove,
}: {
  slot: LyricSlot
  left: number
  top: number
  fontPx: number
  onMove: (next: LyricSlot | null) => void
}) {
  const current = () =>
    getEditor().score.melody.bars[slot.bar]?.[slot.index]?.lyric?.[slot.verse] ?? ''
  const [text, setText] = useState(current)
  const ref = useRef<HTMLInputElement>(null)
  const key = `${slot.verse}:${slot.bar}:${slot.index}`
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the slot changes
  useEffect(() => {
    setText(current())
    ref.current?.focus()
    ref.current?.select()
  }, [key])

  const go = (dir: 1 | -1) => {
    writeSyllable(slot, text)
    onMove(stepSlot(slot, dir))
  }

  return (
    <input
      ref={ref}
      className="lyric-input"
      aria-label={`Lời ${slot.verse + 1}`}
      value={text}
      spellCheck={false}
      autoComplete="off"
      style={{
        transform: `translate(${left}px, ${top}px) translate(-50%, -50%)`,
        fontSize: `${fontPx}px`,
        width: `${Math.max(3.2, text.length * 0.7 + 1.6)}em`,
      }}
      onChange={(e) => {
        const v = e.target.value
        if (/[\s-]/.test(v.trim()) && v.trim().split(/[\s-]+/).length > 1) {
          // a phrase (typed with spaces inside, or pasted)
          onMove(writeWords(slot, v))
          return
        }
        if (/[\s-]$/.test(v) && v.trim() !== '') {
          writeSyllable(slot, v.trim())
          onMove(stepSlot(slot, 1))
          return
        }
        setText(v.replace(/^[\s-]+/, ''))
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault()
          if (e.key === 'Enter') writeSyllable(slot, text)
          onMove(null)
        } else if (e.key === 'Tab') {
          e.preventDefault()
          go(e.shiftKey ? -1 : 1)
        } else if (e.key === 'Backspace' && text === '') {
          e.preventDefault()
          writeSyllable(slot, '')
          onMove(stepSlot(slot, -1))
        } else if (e.key === 'ArrowRight' && ref.current?.selectionStart === text.length) {
          e.preventDefault()
          go(1)
        } else if (e.key === 'ArrowLeft' && ref.current?.selectionStart === 0) {
          e.preventDefault()
          go(-1)
        }
      }}
      onBlur={() => {
        writeSyllable(slot, text)
      }}
    />
  )
}
