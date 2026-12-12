import {
  buildTimeline,
  createPiece,
  insertNote,
  makeNote,
  type Piece,
  rangeTimeline,
} from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import { type Clock, Scheduler, type Sink } from './scheduler'

function piece(): Piece {
  let p = createPiece('2/4', 2)
  for (const [m, i, midi, t, id] of [
    [0, 0, 60, 2, 'a'],
    [0, 1, null, 2, 'r'],
    [1, 0, 64, 4, 'c'],
  ] as const) {
    const r = insertNote(p, m, i, makeNote(midi, t, id))
    if (!r.ok) throw new Error('setup')
    p = r.piece
  }
  return p
}

function setup() {
  let t = 0
  const clock: Clock = { now: () => t }
  const notes: [number, number, number][] = []
  const clicks: [boolean, number][] = []
  const sink: Sink = {
    note: (m, w, d) => notes.push([m, w, d]),
    click: (s, w) => clicks.push([s, w]),
  }
  const sch = new Scheduler(
    sink,
    clock,
    () => 0 as never,
    () => {},
  )
  const advance = (to: number) => {
    while (t < to) {
      t += 0.025
      sch.pump()
    }
  }
  return { sch, notes, clicks, advance, now: () => t }
}

describe('Scheduler', () => {
  it('schedules notes ahead on the audio clock with correct timing at 120 bpm', () => {
    const { sch, notes, advance } = setup()
    sch.start({ timeline: buildTimeline(piece(), 120), bpm: 120 })
    advance(3)
    const d = notes[0]?.[1] ?? 0
    expect(notes.map((n) => n[0])).toEqual([60, 64])
    expect(notes[1]?.[1]).toBeCloseTo(d + 1)
    expect(notes[0]?.[2]).toBeCloseTo(0.5)
    expect(notes[1]?.[2]).toBeCloseTo(1)
    sch.stop()
  })
  it('fires note on/off in order at their times and then onEnd', () => {
    const { sch, advance, now } = setup()
    const log: string[] = []
    sch.start({
      timeline: buildTimeline(piece(), 120),
      bpm: 120,
      onNoteOn: (e) => log.push(`on:${e.noteId}@${now().toFixed(1)}`),
      onNoteOff: (e) => log.push(`off:${e.noteId}`),
      onEnd: () => log.push('end'),
    })
    advance(4)
    expect(log.map((l) => l.split('@')[0])).toEqual([
      'on:a',
      'off:a',
      'on:r',
      'off:r',
      'on:c',
      'off:c',
      'end',
    ])
    expect(sch.playing).toBe(false)
  })
  it('does not sound rests but still reports them', () => {
    const { sch, notes, advance } = setup()
    const on: (number | null)[] = []
    sch.start({ timeline: buildTimeline(piece(), 120), bpm: 120, onNoteOn: (e) => on.push(e.midi) })
    advance(4)
    expect(notes.length).toBe(2)
    expect(on).toEqual([60, null, 64])
  })
  it('metronome clicks strong on the first beat of each measure', () => {
    const { sch, clicks, advance } = setup()
    sch.start({ timeline: buildTimeline(piece(), 120), bpm: 120, metronome: true })
    advance(4)
    expect(clicks.map((c) => c[0])).toEqual([true, false, true, false])
    sch.stop()
  })
  it('loops without stopping', () => {
    const { sch, notes, advance } = setup()
    sch.start({ timeline: buildTimeline(piece(), 120), bpm: 120, loop: true })
    advance(5)
    expect(notes.length).toBeGreaterThanOrEqual(4)
    expect(sch.playing).toBe(true)
    // second pass starts exactly one pass-length (2 s) after the first
    expect((notes[2]?.[1] ?? 0) - (notes[0]?.[1] ?? 0)).toBeCloseTo(2)
    sch.stop()
  })
  it('stop() cancels and calls onEnd once', () => {
    const { sch, advance } = setup()
    let ends = 0
    sch.start({ timeline: buildTimeline(piece(), 120), bpm: 120, onEnd: () => ends++ })
    advance(0.1)
    sch.stop()
    sch.stop()
    advance(5)
    expect(ends).toBe(1)
    expect(sch.playing).toBe(false)
  })
  it('an empty timeline ends immediately', () => {
    const { sch } = setup()
    let ended = false
    sch.start({
      timeline: buildTimeline(createPiece('2/4'), 80),
      bpm: 80,
      onEnd: () => (ended = true),
    })
    expect(ended).toBe(true)
    expect(sch.playing).toBe(false)
  })
  it('tempo changes apply to notes not yet scheduled', () => {
    const { sch, notes, advance } = setup()
    sch.start({ timeline: buildTimeline(piece(), 60), bpm: 60 })
    advance(0.1)
    sch.setBpm(120)
    advance(6)
    expect(notes[0]?.[2]).toBeCloseTo(1) // scheduled at 60 bpm
    expect(notes[1]?.[2]).toBeCloseTo(1) // half note at 120 bpm
    sch.stop()
  })
  it('turning loop on during the last measure keeps playing instead of ending', () => {
    const { sch, notes, advance } = setup()
    sch.start({ timeline: buildTimeline(piece(), 120), bpm: 120 })
    advance(1.9) // everything of the single pass is scheduled, the end is latched
    sch.setLoop(true)
    advance(6)
    expect(sch.playing).toBe(true)
    expect(notes.length).toBeGreaterThanOrEqual(4)
    sch.stop()
  })
  it('stop() closes out notes that are still lit', () => {
    const { sch, advance } = setup()
    const log: string[] = []
    sch.start({
      timeline: buildTimeline(piece(), 120),
      bpm: 120,
      onNoteOn: (e) => log.push(`on:${e.noteId}`),
      onNoteOff: (e) => log.push(`off:${e.noteId}`),
      onEnd: () => log.push('end'),
    })
    advance(0.3) // first note is sounding
    sch.stop()
    expect(log).toEqual(['on:a', 'off:a', 'end'])
  })
  it('count-in clicks one measure before the music even with the metronome off', () => {
    const { sch, notes, clicks, advance } = setup()
    sch.start({ timeline: rangeTimeline(piece(), 120, { countIn: true }), bpm: 120 })
    advance(4)
    expect(clicks.map((c) => c[0])).toEqual([true, false])
    // first note starts after the 1 s measure of count-in
    const t0 = clicks[0]?.[1] ?? 0
    expect((notes[0]?.[1] ?? 0) - t0).toBeCloseTo(1)
    sch.stop()
  })
  it('the count-in is not repeated on later loop passes', () => {
    const { sch, notes, clicks, advance } = setup()
    sch.start({ timeline: rangeTimeline(piece(), 120, { countIn: true }), bpm: 120, loop: true })
    advance(8)
    expect(clicks.length).toBe(2)
    expect(notes.length).toBeGreaterThanOrEqual(4)
    // pass length is 2 s (not 3 s): later passes skip the count-in
    expect((notes[2]?.[1] ?? 0) - (notes[0]?.[1] ?? 0)).toBeCloseTo(2)
    sch.stop()
  })
  it('play-from and A-B ranges schedule only those measures', () => {
    const from = setup()
    from.sch.start({ timeline: rangeTimeline(piece(), 120, { from: 1 }), bpm: 120 })
    from.advance(3)
    expect(from.notes.map((n) => n[0])).toEqual([64])
    from.sch.stop()
    const ab = setup()
    ab.sch.start({
      timeline: rangeTimeline(piece(), 120, { from: 0, to: 0 }),
      bpm: 120,
      loop: true,
    })
    ab.advance(4)
    expect(new Set(ab.notes.map((n) => n[0]))).toEqual(new Set([60]))
    ab.sch.stop()
  })
})
