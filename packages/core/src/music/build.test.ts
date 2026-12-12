import { describe, expect, it } from 'vitest'
import {
  addRow,
  checklist,
  dropCheck,
  fullyBuilt,
  hasCompleteRow,
  isComplete,
  isRowComplete,
  lostNotes,
  missingForPlay,
  placeClef,
  placeEnd,
  placeSig,
  removeClef,
  removePieceOf,
  removeRow,
  removeSig,
  rowCount,
} from './build'
import { makeNote } from './note'
import { blankPiece, createPiece, insertNote, type Piece } from './piece'

function must(r: { ok: boolean; piece?: Piece; reason?: string }): Piece {
  if (!r.ok || !r.piece) throw new Error(`refused: ${r.reason}`)
  return r.piece
}
const built = (): Piece => {
  let p = must(addRow(blankPiece()))
  p = must(placeClef(p, 0))
  return must(placeSig(p, '2/4'))
}
const withNote = (p: Piece, m = 0): Piece => must(insertNote(p, m, 0, makeNote(64, 2, `n${m}`)))

describe('building a page', () => {
  it('starts blank and a strip adds 4 measures, at most 2 strips', () => {
    let p = blankPiece()
    expect(rowCount(p)).toBe(0)
    p = must(addRow(p))
    expect(p.measures.length).toBe(4)
    expect(p.build.clefs).toEqual([false])
    p = must(addRow(p))
    expect(p.measures.length).toBe(8)
    expect(addRow(p)).toEqual({ ok: false, reason: 'limit' })
  })
  it('a clef needs a strip and goes in once per row', () => {
    expect(placeClef(blankPiece(), 0)).toEqual({ ok: false, reason: 'no-row' })
    const p = must(addRow(blankPiece()))
    const c = must(placeClef(p, 0))
    expect(placeClef(c, 0)).toEqual({ ok: false, reason: 'invalid' })
  })
  it('the time signature needs the first clef', () => {
    expect(placeSig(blankPiece(), '2/4')).toEqual({ ok: false, reason: 'no-row' })
    const p = must(addRow(blankPiece()))
    expect(placeSig(p, '2/4')).toEqual({ ok: false, reason: 'no-clef' })
    const second = must(placeClef(must(addRow(p)), 1)) // clef on row 1 only
    expect(placeSig(second, '2/4')).toEqual({ ok: false, reason: 'no-clef' })
  })
  it('placing the time signature sets it; a different one clears the notes', () => {
    let p = withNote(built())
    expect(p.build.sig).toBe(true)
    expect(placeSig(p, '2/4')).toEqual({ ok: false, reason: 'invalid' })
    p = must(placeSig(p, '3/4'))
    expect(p.timeSig).toBe('3/4')
    expect(p.measures.flat().length).toBe(0)
  })
  it('the final barline needs a strip, once', () => {
    expect(placeEnd(blankPiece())).toEqual({ ok: false, reason: 'no-row' })
    const p = must(placeEnd(built()))
    expect(p.build.end).toBe(true)
    expect(placeEnd(p)).toEqual({ ok: false, reason: 'invalid' })
  })
})

describe('can a note be dropped here?', () => {
  it('names the missing piece', () => {
    expect(dropCheck(blankPiece(), 0, 2)).toBe('no-row')
    let p = must(addRow(blankPiece()))
    expect(dropCheck(p, 0, 2)).toBe('no-clef')
    p = must(placeClef(p, 0))
    expect(dropCheck(p, 0, 2)).toBe('no-sig')
    p = must(placeSig(p, '2/4'))
    expect(dropCheck(p, 0, 2)).toBeNull()
    expect(dropCheck(p, 3, 2)).toBeNull()
    expect(dropCheck(p, 4, 2)).toBe('no-row')
  })
  it('every row needs its own clef', () => {
    const p = must(addRow(built()))
    expect(dropCheck(p, 0, 3)).toBeNull()
    expect(dropCheck(p, 4, 3)).toBe('no-clef')
    expect(isRowComplete(p, 1)).toBe(false)
    expect(isRowComplete(must(placeClef(p, 1)), 1)).toBe(true)
  })
  it('Lớp 1 only needs a string', () => {
    expect(dropCheck(blankPiece(), 0, 1)).toBe('no-row')
    expect(dropCheck(must(addRow(blankPiece())), 7, 1)).toBe('no-row')
    expect(dropCheck(must(addRow(blankPiece())), 3, 1)).toBeNull()
  })
})

describe('taking pieces out', () => {
  it('counts the notes that would fall off', () => {
    let p = must(addRow(built()))
    p = must(placeClef(p, 1))
    p = withNote(withNote(p, 0), 5)
    expect(lostNotes(p, 'row')).toBe(1)
    expect(lostNotes(p, 'clef', 1)).toBe(1)
    expect(lostNotes(p, 'clef', 0)).toBe(2) // first clef takes the time signature along
    expect(lostNotes(p, 'sig')).toBe(2)
    expect(lostNotes(p, 'end')).toBe(0)
  })
  it('removing the last row drops its measures and notes', () => {
    let p = must(placeClef(must(addRow(built())), 1))
    p = withNote(p, 6)
    const r = must(removeRow(p))
    expect(r.measures.length).toBe(4)
    expect(r.build.clefs).toEqual([true])
  })
  it('removing the only row resets the time signature and the end bar', () => {
    const r = must(removeRow(must(placeEnd(built()))))
    expect(r.measures.length).toBe(0)
    expect(r.build).toEqual({ clefs: [], sig: false, end: false })
  })
  it('removing the first clef removes the signature and all notes; another clef only its row', () => {
    let p = must(placeClef(must(addRow(built())), 1))
    p = withNote(withNote(p, 0), 5)
    const a = must(removeClef(p, 1))
    expect(a.measures.flat().length).toBe(1)
    expect(a.build.sig).toBe(true)
    const b = must(removeClef(p, 0))
    expect(b.measures.flat().length).toBe(0)
    expect(b.build.sig).toBe(false)
    expect(removeClef(blankPiece(), 0)).toEqual({ ok: false, reason: 'not-found' })
  })
  it('removing the signature clears notes (barlines vanish)', () => {
    const r = must(removeSig(withNote(built())))
    expect(r.build.sig).toBe(false)
    expect(r.measures.flat().length).toBe(0)
    expect(removePieceOf(r, 'sig')).toEqual({ ok: false, reason: 'not-found' })
  })
})

describe('progress', () => {
  it('play needs one complete row; says what is missing', () => {
    expect(missingForPlay(blankPiece(), 2)).toBe('row')
    const p = must(addRow(blankPiece()))
    expect(missingForPlay(p, 2)).toBe('clef')
    expect(missingForPlay(must(placeClef(p, 0)), 2)).toBe('sig')
    expect(missingForPlay(built(), 2)).toBeNull()
    expect(missingForPlay(blankPiece(), 1)).toBe('row')
    expect(missingForPlay(must(addRow(blankPiece())), 1)).toBeNull()
    expect(hasCompleteRow(built())).toBe(true)
    expect(hasCompleteRow(must(addRow(blankPiece())))).toBe(false)
  })
  it('the checklist fills up and completes', () => {
    let p = blankPiece()
    expect(checklist(p, 2)).toEqual({ row: false, clef: false, sig: false, end: false })
    p = must(addRow(p))
    p = must(placeClef(p, 0))
    p = must(placeSig(p, '2/4'))
    expect(isComplete(checklist(p, 2))).toBe(false)
    p = must(placeEnd(p))
    expect(isComplete(checklist(p, 2))).toBe(true)
    const two = must(addRow(p))
    expect(checklist(two, 2).clef).toBe(false)
  })
  it('fullyBuilt completes every row', () => {
    const p = fullyBuilt(createPiece('2/4', 8))
    expect(p.build).toEqual({ clefs: [true, true], sig: true, end: true })
  })
})
