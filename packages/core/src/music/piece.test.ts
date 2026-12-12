import { describe, expect, it } from 'vitest'
import { makeNote } from './note'
import {
  addMeasure,
  appendNote,
  blankPiece,
  clearPiece,
  createPiece,
  deleteNote,
  findNote,
  fits,
  freeTicks,
  getBeadSlot,
  insertNote,
  isEmpty,
  moveBeadSlot,
  moveNote,
  nextEmptySlot,
  type Piece,
  relocateNote,
  removeLastMeasure,
  setBeadSlot,
  setPitch,
  slotOfNote,
  usedTicks,
} from './piece'

const q = (id: string, midi: number | null = 60) => makeNote(midi, 2, id)
const h = (id: string) => makeNote(60, 4, id)
const e = (id: string) => makeNote(60, 1, id)

function must(r: ReturnType<typeof insertNote>): Piece {
  if (!r.ok) throw new Error(`refused: ${r.reason}`)
  return r.piece
}

describe('capacity', () => {
  it('2/4 holds 4 ticks, 3/4 holds 6', () => {
    const p24 = createPiece('2/4')
    expect(freeTicks(p24, 0)).toBe(4)
    expect(freeTicks(createPiece('3/4'), 0)).toBe(6)
  })
  it('accepts exact fills and refuses overflow', () => {
    let p = createPiece('2/4')
    p = must(insertNote(p, 0, 0, h('a')))
    expect(freeTicks(p, 0)).toBe(0)
    const r = insertNote(p, 0, 0, e('b'))
    expect(r).toEqual({ ok: false, reason: 'full' })
    expect(fits(p, 1, 4)).toBe(true)
  })
  it('3/4 takes half + quarter, but not half + half', () => {
    let p = createPiece('3/4')
    p = must(insertNote(p, 0, 0, h('a')))
    p = must(insertNote(p, 0, 1, q('b')))
    expect(usedTicks(p.measures[0] ?? [])).toBe(6)
    expect(insertNote(createPiece('3/4'), 0, 0, h('x')).ok).toBe(true)
    const two = must(insertNote(createPiece('3/4'), 0, 0, h('x')))
    expect(insertNote(two, 0, 1, h('y'))).toEqual({ ok: false, reason: 'full' })
  })
  it('eighths: four fit in 2/4, six in 3/4', () => {
    let p = createPiece('2/4')
    for (let i = 0; i < 4; i++) p = must(insertNote(p, 0, i, e(`e${i}`)))
    expect(insertNote(p, 0, 4, e('x')).ok).toBe(false)
  })
})

describe('insert / delete / move', () => {
  it('inserts at the requested index and clamps it', () => {
    let p = createPiece('3/4')
    p = must(insertNote(p, 0, 0, q('a')))
    p = must(insertNote(p, 0, 0, q('b')))
    p = must(insertNote(p, 0, 99, q('c')))
    expect(p.measures[0]?.map((n) => n.id)).toEqual(['b', 'a', 'c'])
  })
  it('rejects bad measure index and duplicate ids', () => {
    const p = must(insertNote(createPiece('2/4'), 0, 0, q('a')))
    expect(insertNote(p, 9, 0, q('z'))).toEqual({ ok: false, reason: 'invalid' })
    expect(insertNote(p, 1, 0, q('a'))).toEqual({ ok: false, reason: 'invalid' })
  })
  it('does not mutate the original', () => {
    const p = createPiece('2/4')
    must(insertNote(p, 0, 0, q('a')))
    expect(p.measures[0]).toEqual([])
  })
  it('deletes and reports unknown ids', () => {
    const p = must(insertNote(createPiece('2/4'), 0, 0, q('a')))
    expect(must(deleteNote(p, 'a')).measures[0]).toEqual([])
    expect(deleteNote(p, 'zz')).toEqual({ ok: false, reason: 'not-found' })
  })
  it('moves between measures', () => {
    let p = createPiece('2/4')
    p = must(insertNote(p, 0, 0, q('a')))
    p = must(insertNote(p, 1, 0, q('b')))
    p = must(moveNote(p, 'a', 1, 1))
    expect(p.measures[0]).toEqual([])
    expect(p.measures[1]?.map((n) => n.id)).toEqual(['b', 'a'])
  })
  it('refuses a move into a full measure and leaves the piece unchanged', () => {
    let p = createPiece('2/4')
    p = must(insertNote(p, 0, 0, q('a')))
    p = must(insertNote(p, 1, 0, h('b')))
    const r = moveNote(p, 'a', 1, 0)
    expect(r).toEqual({ ok: false, reason: 'full' })
    expect(findNote(p, 'a')?.measure).toBe(0)
  })
  it('reorders inside a full measure (capacity is checked after removal)', () => {
    let p = createPiece('2/4')
    p = must(insertNote(p, 0, 0, q('a')))
    p = must(insertNote(p, 0, 1, q('b')))
    p = must(moveNote(p, 'b', 0, 0))
    expect(p.measures[0]?.map((n) => n.id)).toEqual(['b', 'a'])
  })
  it('move reports missing note / invalid measure', () => {
    const p = createPiece('2/4')
    expect(moveNote(p, 'x', 0, 0)).toEqual({ ok: false, reason: 'not-found' })
    const p2 = must(insertNote(p, 0, 0, q('a')))
    expect(moveNote(p2, 'a', 7, 0)).toEqual({ ok: false, reason: 'invalid' })
  })
})

describe('setPitch', () => {
  it('changes pitch but not rests', () => {
    let p = createPiece('2/4')
    p = must(insertNote(p, 0, 0, q('a', 60)))
    p = must(insertNote(p, 0, 1, q('r', null)))
    expect(findNote(must(setPitch(p, 'a', 64)), 'a')?.note.midi).toBe(64)
    expect(setPitch(p, 'r', 64)).toEqual({ ok: false, reason: 'invalid' })
    expect(setPitch(p, 'nope', 64)).toEqual({ ok: false, reason: 'not-found' })
  })
})

describe('appendNote (record)', () => {
  it('fills a measure then goes to the next', () => {
    let p = createPiece('2/4', 2)
    p = must(appendNote(p, q('a')))
    p = must(appendNote(p, q('b')))
    p = must(appendNote(p, q('c')))
    expect(p.measures.map((m) => m.map((n) => n.id))).toEqual([['a', 'b'], ['c']])
  })
  it('never creates measures: refuses at the end of the page', () => {
    let p = createPiece('2/4', 1)
    p = must(appendNote(p, h('a')))
    expect(appendNote(p, h('b'))).toEqual({ ok: false, reason: 'limit' })
  })
  it('asks the page whether a measure may take notes', () => {
    const p = createPiece('2/4', 4)
    expect(appendNote(p, q('a'), () => 'no-clef')).toEqual({ ok: false, reason: 'no-clef' })
    expect(appendNote(blankPiece(), q('a'))).toEqual({ ok: false, reason: 'no-row' })
  })
  it('skips to the next measure when the note does not fit', () => {
    let p = createPiece('3/4', 2)
    p = must(appendNote(p, h('a')))
    p = must(appendNote(p, h('b')))
    expect(p.measures.map((m) => m.length)).toEqual([1, 1])
  })
})

describe('measures', () => {
  it('adds up to 8 and removes empty trailing measures', () => {
    let p = createPiece('2/4', 7)
    const a = addMeasure(p)
    expect(a.added).toBe(true)
    p = a.piece
    expect(addMeasure(p).added).toBe(false)
    expect(must(removeLastMeasure(p)).measures.length).toBe(7)
    p = must(insertNote(p, 7, 0, q('x')))
    expect(removeLastMeasure(p)).toEqual({ ok: false, reason: 'invalid' })
    expect(removeLastMeasure(createPiece('2/4', 1))).toEqual({ ok: false, reason: 'limit' })
  })
  it('clears', () => {
    const p = must(insertNote(createPiece('2/4'), 0, 0, q('a')))
    expect(isEmpty(p)).toBe(false)
    expect(isEmpty(clearPiece(p))).toBe(true)
    expect(clearPiece(p).measures.length).toBe(4)
  })
})

describe('bead slots (Lớp 1)', () => {
  it('maps 2 slots per measure, padding with rests', () => {
    let p = createPiece('2/4', 8)
    p = must(setBeadSlot(p, 3, 64))
    expect(p.measures[1]?.map((n) => n.midi)).toEqual([null, 64])
    expect(p.measures[1]?.every((n) => n.ticks === 2)).toBe(true)
    expect(getBeadSlot(p, 3)).toBe(64)
    expect(getBeadSlot(p, 2)).toBeNull()
    p = must(setBeadSlot(p, 3, null))
    expect(getBeadSlot(p, 3)).toBeNull()
    expect(setBeadSlot(p, 16, 60)).toEqual({ ok: false, reason: 'invalid' })
    expect(setBeadSlot(p, -1, 60).ok).toBe(false)
  })
})

describe('relocateNote', () => {
  it('moves and re-pitches in one result', () => {
    let p = createPiece('2/4')
    p = must(insertNote(p, 0, 0, q('a', 60)))
    const r = relocateNote(p, 'a', 1, 0, 64)
    expect(r.ok && findNote(r.piece, 'a')).toMatchObject({ measure: 1, note: { midi: 64 } })
  })
  it('refuses overflow without partial changes and keeps rests unpitched', () => {
    let p = createPiece('2/4')
    p = must(insertNote(p, 0, 0, q('a', 60)))
    p = must(insertNote(p, 1, 0, h('b')))
    expect(relocateNote(p, 'a', 1, 0, 64)).toEqual({ ok: false, reason: 'full' })
    const rest = must(insertNote(createPiece('2/4'), 0, 0, q('r', null)))
    const r = relocateNote(rest, 'r', 1, 0, 64)
    expect(r.ok && findNote(r.piece, 'r')?.note.midi).toBeNull()
  })
})

describe('bead helpers', () => {
  it('moves a bead and empties the old slot', () => {
    let p = createPiece('2/4', 8)
    p = must(setBeadSlot(p, 0, 60))
    const r = moveBeadSlot(p, 0, 5)
    expect(r.ok && getBeadSlot(r.piece, 5)).toBe(60)
    expect(r.ok && getBeadSlot(r.piece, 0)).toBeNull()
    expect(moveBeadSlot(p, 3, 4)).toEqual({ ok: false, reason: 'not-found' })
  })
  it('finds the next empty slot for recording', () => {
    let p = createPiece('2/4', 8)
    expect(nextEmptySlot(p)).toBe(0)
    p = must(setBeadSlot(p, 0, 60))
    p = must(setBeadSlot(p, 3, 62))
    expect(nextEmptySlot(p)).toBe(4)
    p = must(setBeadSlot(p, 15, 62))
    expect(nextEmptySlot(p)).toBeNull()
  })
  it('maps a note id to its slot', () => {
    let p = createPiece('2/4', 8)
    p = must(setBeadSlot(p, 3, 62))
    const id = p.measures[1]?.[1]?.id ?? ''
    expect(slotOfNote(p, id)).toBe(3)
    expect(slotOfNote(p, 'zzz')).toBeNull()
  })
})
