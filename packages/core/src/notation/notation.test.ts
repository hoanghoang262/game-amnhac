import { describe, expect, it } from 'vitest'
import { addRow, placeClef } from '../music/build'
import { makeNote } from '../music/note'
import { blankPiece, createPiece, insertNote, type Piece } from '../music/piece'
import { beamPairs } from './beams'
import { insertionX, layoutStaff, locate, pieceHit, systemAt } from './layout'
import { bottomLineY, CLEF_W, GAP, SIDE_PAD, SYSTEM_H } from './metrics'

function build(
  sig: '2/4' | '3/4',
  measures: number,
  specs: [number, number | null, number, string][],
): Piece {
  let p = createPiece(sig, measures)
  const counters = new Map<number, number>()
  for (const [m, midi, ticks, id] of specs) {
    const i = counters.get(m) ?? 0
    const r = insertNote(p, m, i, makeNote(midi, ticks as 1 | 2 | 4, id))
    if (!r.ok) throw new Error(r.reason)
    p = r.piece
    counters.set(m, i + 1)
  }
  return p
}

describe('beamPairs', () => {
  const n = (ticks: number, midi: number | null, id: string) =>
    makeNote(midi, ticks as 1 | 2 | 4, id)
  it('pairs two eighths in one beat', () => {
    expect(beamPairs([n(1, 60, 'a'), n(1, 62, 'b'), n(2, 64, 'c')])).toEqual([['a', 'b']])
  })
  it('does not pair across a beat boundary', () => {
    // quarter, eighth, eighth, eighth: ticks 0-1, 2, 3, 4 -> only the pair starting on an even tick
    expect(beamPairs([n(1, 60, 'a'), n(2, 62, 'b'), n(1, 64, 'c')])).toEqual([])
    expect(
      beamPairs([n(2, 60, 'q'), n(1, 62, 'a'), n(1, 64, 'b'), n(1, 65, 'c'), n(1, 67, 'd')]),
    ).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ])
  })
  it('rests and long notes break a pair', () => {
    expect(beamPairs([n(1, 60, 'a'), n(1, null, 'r')])).toEqual([])
    expect(beamPairs([n(1, 60, 'a'), n(2, 62, 'b')])).toEqual([])
  })
  it('a lone eighth gets no beam', () => {
    expect(beamPairs([n(1, 60, 'a')])).toEqual([])
  })
})

describe('layoutStaff', () => {
  const piece = build('2/4', 4, [
    [0, 60, 2, 'a'],
    [0, 64, 2, 'b'],
    [1, 67, 4, 'c'],
  ])
  it('a strip is always 4 measures; 8 measures are two strips', () => {
    const one = layoutStaff(createPiece('2/4', 4), 1300)
    expect(one.systems.length).toBe(1)
    expect(one.measures.length).toBe(4)
    const two = layoutStaff(createPiece('2/4', 8), 1300)
    expect(two.systems.length).toBe(2)
    expect(two.measures[4]?.system).toBe(1)
    expect(two.height).toBe(2 * SYSTEM_H)
  })
  it('shows a ghost socket for the next strip until there are two', () => {
    expect(layoutStaff(blankPiece(), 900).ghostRow?.index).toBe(0)
    expect(layoutStaff(blankPiece(), 900).height).toBe(SYSTEM_H)
    expect(layoutStaff(createPiece('2/4', 4), 900).ghostRow?.index).toBe(1)
    expect(layoutStaff(createPiece('2/4', 8), 900).ghostRow).toBeNull()
  })
  it('reports which pieces are in place per strip', () => {
    let p = blankPiece()
    const added = addRow(p)
    if (!added.ok) throw new Error('row')
    p = added.piece
    let l = layoutStaff(p, 900)
    expect(l.systems[0]).toMatchObject({ clef: false, sig: false, sigSlot: true, end: false })
    expect(l.measures.every((m) => !m.barlines)).toBe(true)
    const c = placeClef(p, 0)
    if (!c.ok) throw new Error('clef')
    l = layoutStaff(c.piece, 900)
    expect(l.systems[0]?.clef).toBe(true)
    const full = layoutStaff(createPiece('2/4', 8), 900)
    expect(full.measures.every((m) => m.barlines)).toBe(true)
    expect(full.systems[0]?.sig).toBe(true)
    expect(full.systems[1]?.sig).toBe(false)
  })
  it('places notes in order by ticks, inside their measure', () => {
    const l = layoutStaff(piece, 1300)
    const m0 = l.measures[0]
    const [a, b] = m0?.items ?? []
    expect(a && b && a.x < b.x).toBe(true)
    expect(a && m0 && a.x > m0.innerX).toBe(true)
    expect(b && m0 && b.x < m0.innerX + m0.innerWidth).toBe(true)
    expect(m0?.used).toBe(4)
    expect(l.measures[3]?.isLast).toBe(true)
  })
  it('puts pitches on the right staff positions (C4 below the staff, E4 bottom line)', () => {
    const p = build('2/4', 1, [
      [0, 60, 2, 'c4'],
      [0, 64, 2, 'e4'],
    ])
    const m = layoutStaff(p, 800).measures[0]
    const [c4, e4] = m?.items ?? []
    expect(e4?.y).toBe(bottomLineY(0))
    expect(c4?.y).toBe(bottomLineY(0) + GAP)
    expect(c4?.stemUp).toBe(true)
  })
  it('stem direction flips at the middle line', () => {
    const p = build('2/4', 1, [
      [0, 71, 2, 'b4'],
      [0, 67, 2, 'g4'],
    ])
    const [b4, g4] = layoutStaff(p, 800).measures[0]?.items ?? []
    expect(b4?.stemUp).toBe(false)
    expect(g4?.stemUp).toBe(true)
  })
  it('rests sit on the middle line and beamed pairs share a stem direction', () => {
    const p = build('3/4', 1, [
      [0, null, 2, 'r'],
      [0, 79, 1, 'hi'],
      [0, 60, 1, 'lo'],
    ])
    const l = layoutStaff(p, 900)
    const [r, hi, lo] = l.measures[0]?.items ?? []
    expect(r?.y).toBe(bottomLineY(0) - 2 * GAP)
    expect(hi?.beamed && lo?.beamed).toBe(true)
    expect(hi?.stemUp).toBe(lo?.stemUp)
    expect(l.beams.length).toBe(1)
  })
  it('does not break on an empty piece', () => {
    const l = layoutStaff(createPiece('3/4', 2), 700)
    expect(l.measures.every((m) => m.items.length === 0)).toBe(true)
  })
})

describe('locate (x,y -> measure, index, pitch)', () => {
  const piece = build('2/4', 4, [
    [0, 60, 2, 'a'],
    [0, 64, 2, 'b'],
    [1, 67, 2, 'c'],
  ])
  const l = layoutStaff(piece, 1300)
  const m0 = l.measures[0]
  const m1 = l.measures[1]
  if (!m0 || !m1) throw new Error('layout')
  const bl = bottomLineY(0)

  it('picks the measure under x and clamps outside', () => {
    expect(locate(l, m1.x + 5, bl, 2)?.measure).toBe(1)
    expect(locate(l, 0, bl, 2)?.measure).toBe(0)
    expect(locate(l, 99999, bl, 2)?.measure).toBe(3)
  })
  it('computes the insertion index from note centres', () => {
    const a = m0.items[0]
    const b = m0.items[1]
    expect(locate(l, (a?.x ?? 0) - 5, bl, 2)?.index).toBe(0)
    expect(locate(l, (a?.x ?? 0) + 5, bl, 2)?.index).toBe(1)
    expect(locate(l, (b?.x ?? 0) + 5, bl, 2)?.index).toBe(2)
    expect(locate(l, (b?.x ?? 0) + 5, bl, 2)?.startTick).toBe(4)
  })
  it('leaves the dragged note out of the count', () => {
    const b = m0.items[1]
    const t = locate(l, (b?.x ?? 0) + 5, bl, 2, 'b')
    expect(t?.index).toBe(1)
    expect(t?.used).toBe(2)
  })
  it('snaps y to the nearest pitch within the level range', () => {
    expect(locate(l, m0.innerX, bl, 2)?.midi).toBe(64)
    expect(locate(l, m0.innerX, bl - GAP / 2 + 1, 2)?.midi).toBe(65)
    expect(locate(l, m0.innerX, bl + 500, 2)?.midi).toBe(60)
    expect(locate(l, m0.innerX, -500, 2)?.midi).toBe(72) // Lớp 2 ends at C5
    expect(locate(l, m0.innerX, -500, 3)?.midi).toBe(79) // Lớp 3 reaches G5
  })
  it('uses the right strip', () => {
    const two = layoutStaff(createPiece('2/4', 8), 1300)
    const t = locate(two, two.measures[5]?.innerX ?? 0, SYSTEM_H + bottomLineY(0), 2)
    expect(t?.measure).toBe(5)
    expect(t?.midi).toBe(64)
    expect(t?.system).toBe(1)
  })
  it('has nothing to locate on a blank page', () => {
    expect(locate(layoutStaff(blankPiece(), 900), 100, 100, 2)).toBeNull()
    expect(systemAt(layoutStaff(blankPiece(), 900), 5000)).toBe(0)
  })
  it('insertionX is the left edge of the new note slot', () => {
    expect(insertionX(m0, 0)).toBe(m0.innerX)
    expect(insertionX(m0, 2)).toBeCloseTo(m0.innerX + 2 * m0.unit)
  })
})

describe('pieceHit (built pieces under a point)', () => {
  const l = layoutStaff(
    { ...createPiece('2/4', 8), build: { clefs: [true, true], sig: true, end: true } },
    1000,
  )
  const y0 = bottomLineY(0)
  const y1 = SYSTEM_H + bottomLineY(0)
  const first = l.measures[0]
  const last1 = l.measures[7]
  it('finds clef, signature, end bar and the last strip handle', () => {
    expect(pieceHit(l, 40, y0)).toEqual({ piece: 'clef', row: 0 })
    expect(pieceHit(l, SIDE_PAD + CLEF_W + 5, y0)).toEqual({ piece: 'sig', row: 0 })
    expect(pieceHit(l, 40, y1)).toEqual({ piece: 'clef', row: 1 })
    expect(pieceHit(l, (last1?.x ?? 0) + (last1?.width ?? 0) - 2, y1)).toEqual({
      piece: 'end',
      row: 1,
    })
    expect(pieceHit(l, 4, y1)).toEqual({ piece: 'row', row: 1 })
  })
  it('only the last strip can be taken out, and empty places hit nothing', () => {
    expect(pieceHit(l, 4, y0)).toBeNull()
    expect(pieceHit(l, (first?.innerX ?? 0) + 5, y0)).toBeNull()
    expect(pieceHit(l, 40, 99999)).toBeNull()
  })
  it('missing pieces are not hit', () => {
    const half = layoutStaff(
      {
        ...blankPiece(),
        measures: [[], [], [], []],
        build: { clefs: [false], sig: false, end: false },
      },
      900,
    )
    expect(pieceHit(half, 40, y0)).toBeNull()
    expect(pieceHit(half, SIDE_PAD + CLEF_W + 5, y0)).toBeNull()
  })
})
