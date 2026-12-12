import { describe, expect, it } from 'vitest'
import { makeNote } from './note'
import { createPiece, insertNote, type Piece } from './piece'
import { buildTimeline, clampBpm, rangeTimeline, tickSeconds } from './timeline'

function build(p: Piece, specs: [number, number, number | null, number, string][]): Piece {
  let out = p
  for (const [m, i, midi, ticks, id] of specs) {
    const r = insertNote(out, m, i, makeNote(midi, ticks as 1 | 2 | 4, id))
    if (!r.ok) throw new Error(r.reason)
    out = r.piece
  }
  return out
}

describe('timeline', () => {
  it('tick length at 120 BPM is a quarter of a second per quarter note', () => {
    expect(tickSeconds(120)).toBeCloseTo(0.25)
    expect(tickSeconds(60)).toBeCloseTo(0.5)
  })
  it('places notes in sequence with durations', () => {
    const p = build(createPiece('2/4'), [
      [0, 0, 60, 2, 'a'],
      [0, 1, 62, 2, 'b'],
      [1, 0, null, 2, 'r'],
      [1, 1, 64, 2, 'c'],
    ])
    const t = buildTimeline(p, 120)
    expect(t.events.map((e) => [e.noteId, e.time, e.duration, e.midi])).toEqual([
      ['a', 0, 0.5, 60],
      ['b', 0.5, 0.5, 62],
      ['r', 1, 0.5, null],
      ['c', 1.5, 0.5, 64],
    ])
    expect(t.totalSeconds).toBeCloseTo(2)
    expect(t.totalTicks).toBe(8)
  })
  it('a non-full measure is followed by silence', () => {
    const p = build(createPiece('2/4'), [
      [0, 0, 60, 2, 'a'],
      [1, 0, 62, 2, 'b'],
    ])
    const t = buildTimeline(p, 120)
    expect(t.events[1]?.tick).toBe(4)
    expect(t.events[1]?.time).toBeCloseTo(1)
    expect(t.totalTicks).toBe(8)
  })
  it('skips empty leading measures as silence, ignores trailing empties', () => {
    const p = build(createPiece('3/4', 4), [[1, 0, 60, 4, 'a']])
    const t = buildTimeline(p, 60)
    expect(t.events[0]?.tick).toBe(6)
    expect(t.totalTicks).toBe(12)
  })
  it('empty piece has an empty timeline', () => {
    const t = buildTimeline(createPiece('2/4'), 80)
    expect(t.events).toEqual([])
    expect(t.totalTicks).toBe(0)
    expect(t.beats).toEqual([])
  })
  it('beats: strong on the first of each measure', () => {
    const p = build(createPiece('3/4', 2), [[1, 0, 60, 4, 'a']])
    const t = buildTimeline(p, 60)
    expect(t.beats.map((b) => b.strong)).toEqual([true, false, false, true, false, false])
    expect(t.beats[1]?.time).toBeCloseTo(1)
  })
  it('tempo scales time but not ticks', () => {
    const p = build(createPiece('2/4'), [[0, 0, 60, 4, 'a']])
    expect(buildTimeline(p, 60).events[0]?.duration).toBeCloseTo(2)
    expect(buildTimeline(p, 120).events[0]?.duration).toBeCloseTo(1)
    expect(buildTimeline(p, 120).events[0]?.ticks).toBe(4)
  })
  it('clamps bpm to 60..120', () => {
    expect(clampBpm(10)).toBe(60)
    expect(clampBpm(500)).toBe(120)
    expect(clampBpm(79.6)).toBe(80)
  })
})

describe('rangeTimeline', () => {
  const mk = () => {
    let p = createPiece('2/4', 4)
    for (const [m, midi, id] of [
      [0, 60, 'a'],
      [1, 62, 'b'],
      [2, 64, 'c'],
    ] as const) {
      const r = insertNote(p, m, 0, makeNote(midi, 4, id))
      if (!r.ok) throw new Error('setup')
      p = r.piece
    }
    return p
  }
  it('plays from a measure: earlier notes are dropped and ticks shift to zero', () => {
    const tl = rangeTimeline(mk(), 120, { from: 1 })
    expect(tl.events.map((e) => e.noteId)).toEqual(['b', 'c'])
    expect(tl.events[0]?.tick).toBe(0)
    expect(tl.totalTicks).toBe(8)
  })
  it('A-B range keeps only those measures', () => {
    const tl = rangeTimeline(mk(), 120, { from: 1, to: 1 })
    expect(tl.events.map((e) => e.noteId)).toEqual(['b'])
    expect(tl.totalTicks).toBe(4)
  })
  it('count-in adds one measure of lead and shifts events', () => {
    const tl = rangeTimeline(mk(), 120, { countIn: true })
    expect(tl.countInTicks).toBe(4)
    expect(tl.events[0]?.tick).toBe(4)
    expect(tl.beats[0]?.strong).toBe(true)
  })
  it('starting after the last written measure plays nothing (never another measure)', () => {
    const tl = rangeTimeline(mk(), 120, { from: 3 })
    expect(tl.events).toEqual([])
  })
})
