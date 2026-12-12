import { MAX_MEASURES, MEASURES_PER_ROW } from '@vonhac/contracts'
import type { Note } from './note'
import { measureTicks, type TimeSig } from './timesig'

/**
 * What the child has built on the page (jigsaw pieces). A row (staff strip, or a bead string on
 * Lớp 1) holds MEASURES_PER_ROW measures. `clefs[row]` says that row has its clef, `sig` that the
 * time-signature tile was placed (first row; it makes the barlines appear), `end` the final barline.
 */
export interface Build {
  clefs: boolean[]
  sig: boolean
  end: boolean
}

/** A piece is a list of measures; each measure is a list of notes/rests in order. Immutable. */
export interface Piece {
  timeSig: TimeSig
  measures: Note[][]
  build: Build
}

export { MAX_MEASURES, MAX_ROWS, MEASURES_PER_ROW } from '@vonhac/contracts'

/** Why an edit was refused. The `no-*` reasons name the missing building piece. */
export type RefuseReason =
  | 'full'
  | 'invalid'
  | 'not-found'
  | 'limit'
  | 'no-row'
  | 'no-clef'
  | 'no-sig'
export type PieceResult = { ok: true; piece: Piece } | { ok: false; reason: RefuseReason }

const ok = (piece: Piece): PieceResult => ({ ok: true, piece })
const refuse = (reason: RefuseReason): PieceResult => ({ ok: false, reason })

/** A fully built piece (every row has its clef, the time signature is placed). */
export function createPiece(timeSig: TimeSig, measureCount = 4): Piece {
  const rows = Math.ceil(measureCount / MEASURES_PER_ROW)
  return {
    timeSig,
    measures: Array.from({ length: measureCount }, () => []),
    build: { clefs: Array.from({ length: rows }, () => true), sig: true, end: true },
  }
}

/** A truly blank page: nothing built yet. */
export function blankPiece(timeSig: TimeSig = '2/4'): Piece {
  return { timeSig, measures: [], build: { clefs: [], sig: false, end: false } }
}

export function capacity(piece: Piece): number {
  return measureTicks(piece.timeSig)
}

export function usedTicks(measure: readonly Note[]): number {
  return measure.reduce((sum, n) => sum + n.ticks, 0)
}

export function freeTicks(piece: Piece, measureIndex: number): number {
  const m = piece.measures[measureIndex]
  return m ? capacity(piece) - usedTicks(m) : 0
}

export function fits(piece: Piece, measureIndex: number, ticks: number): boolean {
  return freeTicks(piece, measureIndex) >= ticks
}

export function isMeasureFull(piece: Piece, measureIndex: number): boolean {
  return freeTicks(piece, measureIndex) === 0
}

export function isEmpty(piece: Piece): boolean {
  return piece.measures.every((m) => m.length === 0)
}

export interface NoteLocation {
  measure: number
  index: number
  note: Note
}

export function findNote(piece: Piece, id: string): NoteLocation | null {
  for (let m = 0; m < piece.measures.length; m++) {
    const list = piece.measures[m] as Note[]
    const index = list.findIndex((n) => n.id === id)
    if (index >= 0) return { measure: m, index, note: list[index] as Note }
  }
  return null
}

function withMeasure(piece: Piece, measureIndex: number, list: Note[]): Piece {
  return { ...piece, measures: piece.measures.map((m, i) => (i === measureIndex ? list : m)) }
}

/** Insert a note at `index` (0..length) of a measure. Refuses when it would overflow the measure. */
export function insertNote(
  piece: Piece,
  measureIndex: number,
  index: number,
  note: Note,
): PieceResult {
  const list = piece.measures[measureIndex]
  if (!list) return refuse('invalid')
  if (findNote(piece, note.id)) return refuse('invalid')
  if (usedTicks(list) + note.ticks > capacity(piece)) return refuse('full')
  const at = Math.max(0, Math.min(index, list.length))
  return ok(withMeasure(piece, measureIndex, [...list.slice(0, at), note, ...list.slice(at)]))
}

export function deleteNote(piece: Piece, id: string): PieceResult {
  const loc = findNote(piece, id)
  if (!loc) return refuse('not-found')
  return ok(
    withMeasure(
      piece,
      loc.measure,
      (piece.measures[loc.measure] as Note[]).filter((n) => n.id !== id),
    ),
  )
}

/**
 * Move a note to a measure/insertion index. `toIndex` is counted in the destination measure
 * AFTER the note has been taken out of it (natural when dragging inside one measure).
 */
export function moveNote(
  piece: Piece,
  id: string,
  toMeasure: number,
  toIndex: number,
): PieceResult {
  const loc = findNote(piece, id)
  if (!loc) return refuse('not-found')
  if (!piece.measures[toMeasure]) return refuse('invalid')
  const removed = deleteNote(piece, id)
  if (!removed.ok) return removed
  const placed = insertNote(removed.piece, toMeasure, toIndex, loc.note)
  return placed.ok ? placed : refuse(placed.reason)
}

/** Change the pitch of a (non-rest) note. */
export function setPitch(piece: Piece, id: string, midi: number): PieceResult {
  const loc = findNote(piece, id)
  if (!loc) return refuse('not-found')
  if (loc.note.midi === null) return refuse('invalid')
  const list = (piece.measures[loc.measure] as Note[]).map((n) =>
    n.id === id ? { ...n, midi } : n,
  )
  return ok(withMeasure(piece, loc.measure, list))
}

/**
 * Append a note after the last written note ("Ghi từ đàn"): in the last non-empty measure if it
 * fits, else the next one. Never creates measures; `check` tells if a measure may take notes.
 */
export function appendNote(
  piece: Piece,
  note: Note,
  check: (measure: number) => RefuseReason | null = () => null,
): PieceResult {
  let last = -1
  piece.measures.forEach((m, i) => {
    if (m.length > 0) last = i
  })
  let target = Math.max(last, 0)
  if (piece.measures.length === 0) return refuse('no-row')
  if (!fits(piece, target, note.ticks)) target += 1
  if (target >= piece.measures.length) return refuse('limit')
  const why = check(target)
  if (why) return refuse(why)
  const list = piece.measures[target] as Note[]
  return insertNote(piece, target, list.length, note)
}

/** Add an empty measure up to `max`. Returns the same piece when at the limit. */
export function addMeasure(piece: Piece, max = MAX_MEASURES): { piece: Piece; added: boolean } {
  if (piece.measures.length >= max) return { piece, added: false }
  return { piece: { ...piece, measures: [...piece.measures, []] }, added: true }
}

/** Remove the last measure if it is empty and more than `min` remain. */
export function removeLastMeasure(piece: Piece, min = 1): PieceResult {
  if (piece.measures.length <= min) return refuse('limit')
  const last = piece.measures[piece.measures.length - 1] as Note[]
  if (last.length > 0) return refuse('invalid')
  return ok({ ...piece, measures: piece.measures.slice(0, -1) })
}

export function clearPiece(piece: Piece): Piece {
  return { ...piece, measures: piece.measures.map(() => []) }
}

/**
 * Lớp 1 bead row: every measure holds exactly `slotsPerMeasure` quarter-note slots (2 in 2/4).
 * Sets slot `slot` (0-based across the row) to a pitch, or to a rest (midi = null). Padding is rests.
 */
export function setBeadSlot(
  piece: Piece,
  slot: number,
  midi: number | null,
  id?: string,
): PieceResult {
  const per = capacity(piece) / 2
  const mi = Math.floor(slot / per)
  const si = slot % per
  const list = piece.measures[mi]
  if (!list || slot < 0) return refuse('invalid')
  const slots: Note[] = Array.from({ length: per }, (_, i) => {
    const existing = list[i]
    return existing && existing.ticks === 2
      ? existing
      : { id: `bead-${mi}-${i}`, midi: null, ticks: 2 }
  })
  slots[si] = { id: id ?? `bead-${mi}-${si}`, midi, ticks: 2 }
  return ok(withMeasure(piece, mi, slots))
}

/** Read a bead slot (pitch, or null for an empty/rest slot). */
export function getBeadSlot(piece: Piece, slot: number): number | null {
  const per = capacity(piece) / 2
  const note = piece.measures[Math.floor(slot / per)]?.[slot % per]
  return note?.midi ?? null
}

/** Move a note to another measure/index and change its pitch in one step (a single undo). */
export function relocateNote(
  piece: Piece,
  id: string,
  toMeasure: number,
  toIndex: number,
  midi: number | null,
): PieceResult {
  const moved = moveNote(piece, id, toMeasure, toIndex)
  if (!moved.ok) return moved
  if (midi === null) return moved
  const loc = findNote(piece, id)
  if (!loc || loc.note.midi === null || loc.note.midi === midi) return moved
  return setPitch(moved.piece, id, midi)
}

/** Lớp 1: move a bead from one slot to another (the old slot becomes empty). */
export function moveBeadSlot(piece: Piece, from: number, to: number): PieceResult {
  const midi = getBeadSlot(piece, from)
  if (midi === null) return refuse('not-found')
  if (from === to) return ok(piece)
  const cleared = setBeadSlot(piece, from, null)
  if (!cleared.ok) return cleared
  return setBeadSlot(cleared.piece, to, midi)
}

/** Lớp 1: index of the slot that follows the last filled one (first slot when empty), or null at the end. */
export function nextEmptySlot(piece: Piece): number | null {
  const per = capacity(piece) / 2
  const total = piece.measures.length * per
  let last = -1
  for (let s = 0; s < total; s++) if (getBeadSlot(piece, s) !== null) last = s
  const next = last + 1
  return next < total ? next : null
}

/** Lớp 1: slot index of a bead/rest note id, or null. */
export function slotOfNote(piece: Piece, id: string): number | null {
  const loc = findNote(piece, id)
  return loc ? loc.measure * (capacity(piece) / 2) + loc.index : null
}
