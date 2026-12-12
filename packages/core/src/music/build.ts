import { LEVELS, type LevelId } from './levels'
import {
  type Build,
  MAX_ROWS,
  MEASURES_PER_ROW,
  type Piece,
  type PieceResult,
  type RefuseReason,
} from './piece'
import type { TimeSig } from './timesig'

/** The jigsaw pieces of a page. */
export type PieceKind = 'row' | 'clef' | 'sig' | 'end'

const ok = (piece: Piece): PieceResult => ({ ok: true, piece })
const refuse = (reason: RefuseReason): PieceResult => ({ ok: false, reason })

export function rowCount(piece: Piece): number {
  return Math.ceil(piece.measures.length / MEASURES_PER_ROW)
}

export function rowOf(measure: number): number {
  return Math.floor(measure / MEASURES_PER_ROW)
}

export function noteCount(piece: Piece, rows?: number[]): number {
  return piece.measures.reduce(
    (sum, m, i) => (!rows || rows.includes(rowOf(i)) ? sum + m.length : sum),
    0,
  )
}

/** A staff row can take notes only when it has its clef and the time signature is placed. */
export function isRowComplete(piece: Piece, row: number): boolean {
  return row < rowCount(piece) && !!piece.build.clefs[row] && piece.build.sig
}

export function hasCompleteRow(piece: Piece): boolean {
  for (let r = 0; r < rowCount(piece); r++) if (isRowComplete(piece, r)) return true
  return false
}

/**
 * Can a note/bead be dropped in this measure? Returns null if yes, else the missing piece
 * ('no-row', 'no-clef', 'no-sig') that the UI points at.
 */
export function dropCheck(piece: Piece, measure: number, level: LevelId): RefuseReason | null {
  if (measure < 0 || measure >= piece.measures.length) return 'no-row'
  if (!LEVELS[level].staff) return null
  const row = rowOf(measure)
  if (!piece.build.clefs[row]) return 'no-clef'
  if (!piece.build.sig) return 'no-sig'
  return null
}

/** Which piece should the Play button point at, if the page cannot play yet? */
export function missingForPlay(piece: Piece, level: LevelId): 'row' | 'clef' | 'sig' | null {
  if (piece.measures.length === 0) return 'row'
  if (!LEVELS[level].staff) return null
  if (!piece.build.clefs.some(Boolean)) return 'clef'
  if (!piece.build.sig) return 'sig'
  return null
}

/** Add a staff strip (or bead string): 4 more measures, up to MAX_ROWS rows. */
export function addRow(piece: Piece): PieceResult {
  if (rowCount(piece) >= MAX_ROWS) return refuse('limit')
  return ok({
    ...piece,
    measures: [...piece.measures, ...Array.from({ length: MEASURES_PER_ROW }, () => [])],
    build: { ...piece.build, clefs: [...piece.build.clefs, false] },
  })
}

export function placeClef(piece: Piece, row: number): PieceResult {
  if (row < 0 || row >= rowCount(piece)) return refuse('no-row')
  if (piece.build.clefs[row]) return refuse('invalid')
  const clefs = piece.build.clefs.map((c, i) => (i === row ? true : c))
  return ok({ ...piece, build: { ...piece.build, clefs } })
}

/**
 * Place the time-signature tile (after the clef of the first row). Choosing a different signature
 * than the one on the page clears the notes (their measures would no longer fit).
 */
export function placeSig(piece: Piece, sig: TimeSig): PieceResult {
  if (rowCount(piece) === 0) return refuse('no-row')
  if (!piece.build.clefs[0]) return refuse('no-clef')
  if (piece.build.sig && piece.timeSig === sig) return refuse('invalid')
  const measures =
    piece.build.sig && piece.timeSig !== sig ? piece.measures.map(() => []) : piece.measures
  return ok({ ...piece, timeSig: sig, measures, build: { ...piece.build, sig: true } })
}

/** Final double barline: needs at least one row. */
export function placeEnd(piece: Piece): PieceResult {
  if (rowCount(piece) === 0) return refuse('no-row')
  if (piece.build.end) return refuse('invalid')
  return ok({ ...piece, build: { ...piece.build, end: true } })
}

function clearRows(piece: Piece, rows: number[]): Piece['measures'] {
  return piece.measures.map((m, i) => (rows.includes(rowOf(i)) ? [] : m))
}

/** How many notes fall off if this piece is taken out (for the picture confirm). */
export function lostNotes(piece: Piece, kind: PieceKind, row = 0): number {
  if (kind === 'row') return noteCount(piece, [rowCount(piece) - 1])
  if (kind === 'clef') return row === 0 ? noteCount(piece) : noteCount(piece, [row])
  if (kind === 'sig') return noteCount(piece)
  return 0
}

export function removeRow(piece: Piece): PieceResult {
  const rows = rowCount(piece)
  if (rows === 0) return refuse('not-found')
  const left = rows - 1
  const build: Build = {
    clefs: piece.build.clefs.slice(0, left),
    sig: left === 0 ? false : piece.build.sig,
    end: left === 0 ? false : piece.build.end,
  }
  return ok({ ...piece, measures: piece.measures.slice(0, left * MEASURES_PER_ROW), build })
}

/** Taking out the first row's clef also takes out the time signature (it sits after the clef). */
export function removeClef(piece: Piece, row: number): PieceResult {
  if (!piece.build.clefs[row]) return refuse('not-found')
  const clefs = piece.build.clefs.map((c, i) => (i === row ? false : c))
  if (row === 0) {
    return ok({
      ...piece,
      measures: piece.measures.map(() => []),
      build: { ...piece.build, clefs, sig: false },
    })
  }
  return ok({ ...piece, measures: clearRows(piece, [row]), build: { ...piece.build, clefs } })
}

export function removeSig(piece: Piece): PieceResult {
  if (!piece.build.sig) return refuse('not-found')
  return ok({
    ...piece,
    measures: piece.measures.map(() => []),
    build: { ...piece.build, sig: false },
  })
}

export function removeEnd(piece: Piece): PieceResult {
  if (!piece.build.end) return refuse('not-found')
  return ok({ ...piece, build: { ...piece.build, end: false } })
}

export function removePieceOf(piece: Piece, kind: PieceKind, row = 0): PieceResult {
  switch (kind) {
    case 'row':
      return removeRow(piece)
    case 'clef':
      return removeClef(piece, row)
    case 'sig':
      return removeSig(piece)
    case 'end':
      return removeEnd(piece)
  }
}

export interface Checklist {
  row: boolean
  clef: boolean
  sig: boolean
  end: boolean
}

/** The four icons of the progress checklist. A row needs every strip to have its clef. */
export function checklist(piece: Piece, level: LevelId): Checklist {
  const rows = rowCount(piece)
  if (!LEVELS[level].staff) return { row: rows > 0, clef: rows > 0, sig: rows > 0, end: rows === 2 }
  return {
    row: rows > 0,
    clef: rows > 0 && piece.build.clefs.every(Boolean),
    sig: piece.build.sig,
    end: piece.build.end,
  }
}

export function isComplete(c: Checklist): boolean {
  return c.row && c.clef && c.sig && c.end
}

/** A page where every piece is already in place (examples, migrated pages). */
export function fullyBuilt(piece: Piece, withEnd = true): Piece {
  const rows = rowCount(piece)
  return {
    ...piece,
    build: { clefs: Array.from({ length: rows }, () => true), sig: true, end: withEnd },
  }
}
