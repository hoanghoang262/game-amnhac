import { dropCheck } from './build'
import { allowedTicks, canWrite, type LevelId } from './levels'
import { makeNote, type Note } from './note'
import { capacity, type Piece, type PieceResult } from './piece'

/** Copy of a measure's notes with fresh ids (for the clipboard). */
export function copyMeasureNotes(piece: Piece, measure: number): Note[] {
  return (piece.measures[measure] ?? []).map((n) => makeNote(n.midi, n.ticks))
}

/** Put notes into a measure, replacing what was there. Refuses if the measure's row lacks pieces. */
export function pasteMeasureNotes(
  piece: Piece,
  measure: number,
  notes: readonly Note[],
  level: LevelId,
): PieceResult {
  const why = dropCheck(piece, measure, level)
  if (why) return { ok: false, reason: why }
  if (notes.some((n) => n.midi !== null && !canWrite(level, n.midi))) {
    return { ok: false, reason: 'invalid' }
  }
  // Durations must be ones this level can write (Lớp 1: whole quarter beats only) and must fit.
  for (const n of notes) {
    if (!allowedTicks(level, n.midi === null).includes(n.ticks))
      return { ok: false, reason: 'invalid' }
    if (level === 1 && n.ticks !== 2) return { ok: false, reason: 'invalid' }
  }
  if (notes.reduce((a, n) => a + n.ticks, 0) > capacity(piece)) return { ok: false, reason: 'full' }
  const fresh = notes.map((n) => makeNote(n.midi, n.ticks))
  const measures = piece.measures.map((m, i) => (i === measure ? fresh : m))
  return { ok: true, piece: { ...piece, measures } }
}

/** Duplicate a measure into the next one (replacing it). */
export function duplicateMeasure(piece: Piece, measure: number, level: LevelId): PieceResult {
  if (measure + 1 >= piece.measures.length) return { ok: false, reason: 'limit' }
  return pasteMeasureNotes(piece, measure + 1, copyMeasureNotes(piece, measure), level)
}

/** Pitch `steps` natural notes (white keys) above (+) or below (-) `midi`. */
export function stepNatural(midi: number, steps: number): number {
  let cur = midi
  let left = Math.abs(steps)
  const dir = steps < 0 ? -1 : 1
  while (left > 0) {
    cur += dir
    if (![1, 3, 6, 8, 10].includes(((cur % 12) + 12) % 12)) left -= 1
  }
  return cur
}

/** Move every note up or down by `steps` natural notes; refuses when any would leave the level's range. */
export function transposePiece(piece: Piece, steps: number, level: LevelId): PieceResult {
  const naturals = (m: number) => stepNatural(m, steps)
  const measures = piece.measures.map((m) =>
    m.map((n) => (n.midi === null ? n : { ...n, midi: naturals(n.midi) })),
  )
  for (const m of measures) {
    for (const n of m)
      if (n.midi !== null && !canWrite(level, n.midi)) return { ok: false, reason: 'invalid' }
  }
  return { ok: true, piece: { ...piece, measures } }
}
