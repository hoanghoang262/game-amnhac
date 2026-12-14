import { describe, expect, it } from 'vitest'
import {
  addMelodyTrack,
  addRhythmRow,
  insertScoreNote,
  placeNoteOnTrack,
  setKey,
  setPickup,
  setRhythmHit,
  setTranspose,
  toggleTie,
  toggleTieOnTrack,
} from './edit'
import { keyAccidental, soundingMidi } from './model'
import { newScoreFromPreset } from './presets'
import { must, songScore } from './testing'
import { buildPlayTimeline, rangePlayTimeline } from './timeline'

const mel = (s: ReturnType<typeof songScore>, bpm = 60) =>
  buildPlayTimeline(s, bpm).events.filter((e) => e.track === 'melody' && !e.rest)

describe('sounding pitch', () => {
  it('applies key signatures and transpose', () => {
    expect(soundingMidi(71, 'F', 0)).toBe(70) // B -> Bb
    expect(soundingMidi(65, 'G', 0)).toBe(66) // F -> F#
    expect(soundingMidi(65, 'D', 0)).toBe(66)
    expect(soundingMidi(72, 'D', 0)).toBe(73) // C -> C#
    expect(soundingMidi(72, 'G', 0)).toBe(72)
    expect(soundingMidi(60, 'C', 3)).toBe(63)
    expect(soundingMidi(71, 'F', -2)).toBe(68)
    expect(keyAccidental('C', 71)).toBe(0)
  })
})

describe('buildPlayTimeline', () => {
  it('times notes at 60 bpm (one sixteenth = 0.25 s) and merges tie chains', () => {
    let s = newScoreFromPreset('lop3', { bars: 3, rhythmRows: 0 })
    for (let b = 0; b < 3; b++) s = must(insertScoreNote(s, b, 0, { p: 67, d: 8 }))
    s = must(toggleTie(s, 0, 0))
    s = must(toggleTie(s, 1, 0))
    const ev = buildPlayTimeline(s, 60).events.filter((e) => !e.rest)
    expect(ev).toHaveLength(1)
    expect(ev[0]).toMatchObject({ tick: 0, ticks: 24, time: 0, duration: 6, bar: 0, endBar: 2 })
  })
  it('a tie to a different pitch does not merge', () => {
    const s = newScoreFromPreset('lop3', { bars: 1, rhythmRows: 0 })
    const a = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    const raw = {
      ...a,
      melody: {
        ...a.melody,
        bars: [
          [
            { p: 60, d: 4, tie: true as const },
            { p: 62, d: 4 },
          ],
        ],
      },
    }
    expect(buildPlayTimeline(raw, 60).events.filter((e) => !e.rest)).toHaveLength(2)
  })
  it('key, transpose, pickup offsets and rests', () => {
    let s = songScore(4)
    s = setTranspose(s, 2)
    const t = buildPlayTimeline(s, 120)
    const first = t.events[0]
    expect(first).toMatchObject({ tick: 0, ticks: 2, bar: 0, track: 'melody' })
    expect(first?.midi).toBe(60 + 2) // C in key F is natural
    expect(t.bars[1]).toMatchObject({ tick: 2, ticks: 8 })
    expect(t.bars[2]?.tick).toBe(10)
    expect(t.totalTicks).toBe(2 + 4 * 8)
    expect(t.totalSeconds).toBeCloseTo((34 * 60) / 120 / 4)
    // key F: the 7th scale pitch B (71) sounds as Bb
    const b = mel(setKey(s, 'F')).find((e) => e.midi === 71 - 1 + 2)
    expect(b).toBeDefined()
  })
  it('beats: strong on downbeats counted from the end of the pickup', () => {
    const s = must(setPickup(newScoreFromPreset('lop3', { bars: 2 }), 2))
    const withNote = must(insertScoreNote(s, 2, 0, { p: 60, d: 8 }))
    const t = buildPlayTimeline(withNote, 60)
    // pickup of one eighth: first beat sits at tick 2, strong; then 6 weak, 10 strong ...
    expect(t.beats.slice(0, 3).map((b) => [b.tick, b.strong])).toEqual([
      [2, true],
      [6, false],
      [10, true],
    ])
  })
  it('3/4 and sixteenths', () => {
    let s = newScoreFromPreset('lop3', { bars: 2, timeSig: '3/4', rhythmRows: 0 })
    s = must(insertScoreNote(s, 1, 0, { p: 60, d: 3 }))
    s = must(insertScoreNote(s, 1, 1, { p: 62, d: 1 }))
    const t = buildPlayTimeline(s, 60)
    expect(t.bars[1]).toMatchObject({ tick: 12, ticks: 12 })
    expect(t.events.filter((e) => !e.rest).map((e) => [e.tick, e.ticks])).toEqual([
      [12, 3],
      [15, 1],
    ])
    expect(t.beats.filter((b) => b.strong).map((b) => b.tick)).toEqual([0, 12])
    expect(t.beats.map((b) => b.tick)).toEqual([0, 4, 8, 12, 16, 20])
  })
  it('rhythm rows line up with melody ticks, flag rests, and come after melody on ties in time', () => {
    const s = songScore(4)
    const t = buildPlayTimeline(s, 90)
    const hit = t.events.filter((e) => e.track === 'r1')
    expect(hit.every((e) => e.perc === 'trong' && e.midi === null)).toBe(true)
    for (const h of hit) {
      expect(t.events.some((e) => e.track === 'melody' && e.tick === h.tick)).toBe(true)
    }
    for (let i = 1; i < t.events.length; i++) {
      expect((t.events[i] as { time: number }).time).toBeGreaterThanOrEqual(
        (t.events[i - 1] as { time: number }).time,
      )
    }
    let r = must(insertScoreNote(newScoreFromPreset('lop3', { bars: 1 }), 0, 0, { p: null, d: 8 }))
    r = must(setRhythmHit(r, 'r1', 0, 0, { d: 4, rest: true }))
    const ev = buildPlayTimeline(r, 60).events
    expect(ev.every((e) => e.rest === true)).toBe(true)
  })
  it('empty bars still produce a melody rest event', () => {
    let s = newScoreFromPreset('lop3', { bars: 3, rhythmRows: 0 })
    s = must(insertScoreNote(s, 2, 0, { p: 60, d: 8 }))
    const ev = buildPlayTimeline(s, 60).events
    expect(ev.filter((e) => e.bar < 2).every((e) => e.rest && e.track === 'melody')).toBe(true)
    expect(new Set(ev.map((e) => e.bar))).toEqual(new Set([0, 1, 2]))
  })
})

describe('rangePlayTimeline', () => {
  it('shifts a bar range to zero and adds a count-in', () => {
    const s = songScore(8)
    const r = rangePlayTimeline(s, 60, { from: 3, to: 4 })
    expect(r.events.every((e) => e.bar >= 3 && e.bar <= 4)).toBe(true)
    expect(r.events[0]?.tick).toBe(0)
    expect(r.totalTicks).toBe(16)
    const c = rangePlayTimeline(s, 60, { from: 3, to: 4, countIn: true })
    expect(c.countInTicks).toBe(8)
    expect(c.events[0]?.tick).toBe(8)
    expect(c.beats.slice(0, 2).map((b) => b.tick)).toEqual([0, 4])
    expect(c.totalTicks).toBe(24)
    expect(rangePlayTimeline(s, 60, { from: 99 }).events).toEqual([])
  })
})

describe('rangePlayTimeline clips tie chains', () => {
  const tied = () => {
    let s = newScoreFromPreset('lop3', { bars: 4, rhythmRows: 0 })
    for (let b = 0; b < 3; b++) s = must(insertScoreNote(s, b, 0, { p: 67, d: 8 }))
    s = must(insertScoreNote(s, 3, 0, { p: 60, d: 8 }))
    s = must(toggleTie(s, 0, 0))
    return must(toggleTie(s, 1, 0)) // chain over bars 0..2 (24 ticks)
  }
  it('starts a partial note at the range start with the remaining length', () => {
    const r = rangePlayTimeline(tied(), 60, { from: 1, to: 3 })
    const first = r.events[0]
    expect(first).toMatchObject({ tick: 0, ticks: 16, bar: 0 })
    expect(first?.midi).toBe(67)
    expect(r.events.filter((e) => !e.rest)).toHaveLength(2)
  })
  it('ends a chain that runs past the range end at the range end', () => {
    const r = rangePlayTimeline(tied(), 60, { from: 0, to: 1 })
    expect(r.events[0]).toMatchObject({ tick: 0, ticks: 16 })
    expect(r.totalTicks).toBe(16)
    expect(r.events.every((e) => e.tick + e.ticks <= 16)).toBe(true)
  })
  it('does not tie across empty bars or gaps', () => {
    let s = newScoreFromPreset('lop3', { bars: 3, rhythmRows: 0 })
    s = must(insertScoreNote(s, 0, 0, { p: 67, d: 4 })) // bar not full
    s = must(insertScoreNote(s, 1, 0, { p: 67, d: 8 }))
    expect(toggleTie(s, 0, 0).ok).toBe(false)
    const raw = {
      ...s,
      melody: {
        ...s.melody,
        bars: [[{ p: 67, d: 4, tie: true as const }], ...s.melody.bars.slice(1)],
      },
    }
    expect(buildPlayTimeline(raw, 60).events.filter((e) => !e.rest)).toHaveLength(2)
  })
})

describe('multi-instrument band timeline (up to 3 melodies + 3 percussion)', () => {
  it('emits sorted simultaneous events for primary melody, extraMelodies and percussion with instruments and ties', () => {
    let s = newScoreFromPreset('lop3', { bars: 3, rhythmRows: 1 })
    s = setKey(s, 'F')
    s = setTranspose(s, 2)
    s = must(addMelodyTrack(s, 'sao'))
    s = must(addMelodyTrack(s, 'dan-bau'))
    s = must(addRhythmRow(s, 'thanh-phach'))
    s = must(addRhythmRow(s, 'song-loan'))

    // Beat 0 across all 3 melodies + 3 percussion
    s = must(placeNoteOnTrack(s, 'melody', 0, 0, { p: 60, d: 8 }))
    s = must(placeNoteOnTrack(s, 'm2', 0, 0, { p: 71, d: 8 })) // B4 -> Bb4 in key F, +2 transpose = 72
    s = must(placeNoteOnTrack(s, 'm2', 1, 0, { p: 71, d: 8 }))
    s = must(toggleTieOnTrack(s, 'm2', 0, 0)) // tie chain across barline on extra track!
    s = must(placeNoteOnTrack(s, 'm3', 0, 0, { p: 64, d: 4 }))
    s = must(placeNoteOnTrack(s, 'm3', 2, 0, { p: 67, d: 8 })) // bar 2 only on m3 -> extends totalTicks!
    s = must(setRhythmHit(s, 'r1', 0, 0, { d: 4 }))
    s = must(setRhythmHit(s, 'r2', 0, 0, { d: 4 }))
    s = must(setRhythmHit(s, 'r3', 0, 0, { d: 4 }))

    const tl = buildPlayTimeline(s, 60)
    expect(tl.totalTicks).toBe(24)

    // At tick 0: melody, m2, m3, r1, r2, r3 in deterministic track order
    const atZero = tl.events.filter((e) => e.tick === 0)
    expect(atZero.map((e) => e.track)).toEqual(['melody', 'm2', 'm3', 'r1', 'r2', 'r3'])
    expect(atZero[0]).toMatchObject({ track: 'melody', instrument: 'piano', midi: 62, ticks: 8 })
    expect(atZero[1]).toMatchObject({
      track: 'm2',
      instrument: 'sao',
      midi: 72, // 71 - 1 (F key Bb) + 2 transpose
      ticks: 16,
      bar: 0,
      endBar: 1,
      endIndex: 0,
    })
    expect(atZero[2]).toMatchObject({ track: 'm3', instrument: 'dan-bau', midi: 66, ticks: 4 })

    // Only one merged event on m2 (bar 1 note consumed by tie)
    expect(tl.events.filter((e) => e.track === 'm2' && !e.rest)).toHaveLength(1)

    // rangePlayTimeline clips tie chains on extraMelodies identically to primary melody
    const ranged = rangePlayTimeline(s, 60, { from: 1, to: 2 })
    const m2Clipped = ranged.events.find((e) => e.track === 'm2' && !e.rest)
    expect(m2Clipped).toMatchObject({ tick: 0, ticks: 8, midi: 72, instrument: 'sao' })
    const m3Bar2 = ranged.events.find((e) => e.track === 'm3' && !e.rest)
    expect(m3Bar2).toMatchObject({ tick: 8, ticks: 8, midi: 69, instrument: 'dan-bau' })
  })

  it('plays explicit accidentals via noteSoundingMidi and merges ties by sounding pitch', () => {
    let s = newScoreFromPreset('lop3', { bars: 2, rhythmRows: 0 })
    s = setKey(s, 'G')
    // Bar 0: F (key sharp = 66) tied to explicit F# (66) -> merged into one 8-tick event at MIDI 66
    s = must(insertScoreNote(s, 0, 0, { p: 65, d: 4 }))
    s = must(insertScoreNote(s, 0, 1, { p: 65, d: 4, acc: 'sharp' }))
    s = must(toggleTieOnTrack(s, 'melody', 0, 0))
    // Bar 1: F♮ (65) followed by Bb (70)
    s = must(insertScoreNote(s, 1, 0, { p: 65, d: 4, acc: 'natural' }))
    s = must(insertScoreNote(s, 1, 1, { p: 71, d: 4, acc: 'flat' }))

    const tl = buildPlayTimeline(s, 60)
    const mel = tl.events.filter((e) => e.track === 'melody' && !e.rest)
    expect(mel).toHaveLength(3)
    expect(mel[0]).toMatchObject({ tick: 0, ticks: 8, midi: 66, endBar: 0, endIndex: 1 })
    expect(mel[1]).toMatchObject({ tick: 8, ticks: 4, midi: 65 })
    expect(mel[2]).toMatchObject({ tick: 12, ticks: 4, midi: 70 })
  })
})
