import {
  barCapacity,
  MAX_SCORE_BARS,
  parseStoredScore,
  SCORE_DURATIONS,
  toStoredScore,
} from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import { addMelodyTrack, insertScoreNote, setKey } from './edit'
import { barCount, noteSoundingMidi, ticksUsed } from './model'
import { newScoreFromPreset } from './presets'
import {
  decomposeTicks,
  quantizeLiveNotes,
  quantizeLivePercHits,
  stepInsertNote,
  stepInsertPercHit,
} from './quantize'
import { must } from './testing'

describe('decomposeTicks', () => {
  it('greedily splits positive integers into valid SCORE_DURATIONS', () => {
    expect(decomposeTicks(0)).toEqual([])
    expect(decomposeTicks(-3)).toEqual([])
    expect(decomposeTicks(1)).toEqual([1])
    expect(decomposeTicks(5)).toEqual([4, 1])
    expect(decomposeTicks(7)).toEqual([6, 1])
    expect(decomposeTicks(10)).toEqual([8, 2])
    expect(decomposeTicks(16)).toEqual([16])
    expect(decomposeTicks(20)).toEqual([16, 4])
    for (let t = 1; t <= 32; t++) {
      const parts = decomposeTicks(t)
      expect(parts.reduce((a, b) => a + b, 0)).toBe(t)
      expect(parts.every((d) => SCORE_DURATIONS.includes(d))).toBe(true)
    }
  })
})

describe('stepInsertNote & stepInsertPercHit', () => {
  it('auto-splits pitched notes across barlines with tie: true and never ties rests', () => {
    let s = newScoreFromPreset('lop1', { bars: 2, timeSig: '2/4', rhythmRows: 1 })
    s = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    // Insert a half note (8 ticks) when only 4 ticks remain in bar 0 -> splits 4~ | 4 across barline
    const r = stepInsertNote(s, 'melody', { p: 65, d: 8, acc: 'sharp' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.melody.bars[0]).toEqual([
      { p: 60, d: 4 },
      { p: 65, d: 4, acc: 'sharp', tie: true },
    ])
    expect(r.score.melody.bars[1]).toEqual([{ p: 65, d: 4, acc: 'sharp' }])
    expect(r.nextBar).toBe(1)

    // Rest spilling across barline is NEVER tied and auto-adds a 3rd bar padding rhythm rows too
    const r2 = stepInsertNote(r.score, 'melody', { p: null, d: 8 })
    expect(r2.ok).toBe(true)
    if (!r2.ok) return
    expect(barCount(r2.score)).toBe(3)
    expect(r2.score.rhythm[0]?.bars).toHaveLength(3)
    expect(r2.score.melody.bars[1]?.[1]).toEqual({ p: null, d: 4 })
    expect(r2.score.melody.bars[1]?.[1]?.tie).toBeUndefined()
    expect(r2.score.melody.bars[2]).toEqual([{ p: null, d: 4 }])
    expect(parseStoredScore(toStoredScore(r2.score)).ok).toBe(true)
  })

  it('refuses range on C6+sharp, C3+flat, and out-of-range pitches, and enforces 32-bar limit', () => {
    const s = newScoreFromPreset('lop1', { bars: 1, timeSig: '2/4' })
    expect(stepInsertNote(s, 'melody', { p: 84, d: 4, acc: 'sharp' })).toEqual({
      ok: false,
      reason: 'range',
    })
    expect(stepInsertNote(s, 'melody', { p: 48, d: 4, acc: 'flat' })).toEqual({
      ok: false,
      reason: 'range',
    })
    expect(stepInsertNote(s, 'melody', { p: 48, d: 4 }).ok).toBe(true)
    expect(stepInsertNote(s, 'melody', { p: 84, d: 4 }).ok).toBe(true)

    // Fill 32 bars completely -> next insert refuses 'limit' without partial mutation
    let full = newScoreFromPreset('lop1', { bars: MAX_SCORE_BARS, timeSig: '2/4', rhythmRows: 0 })
    for (let b = 0; b < MAX_SCORE_BARS; b++) {
      full = must(insertScoreNote(full, b, 0, { p: 60, d: 8 }))
    }
    expect(stepInsertNote(full, 'melody', { p: 64, d: 4 })).toEqual({
      ok: false,
      reason: 'limit',
    })
  })

  it('works on extra melody tracks and percussion rows, keeping all bar arrays equal length', () => {
    let s = newScoreFromPreset('lop1', { bars: 1, timeSig: '2/4', rhythmRows: 1 })
    s = must(addMelodyTrack(s, 'sao'))
    const r = stepInsertNote(s, 'm2', { p: 67, d: 12 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(barCount(r.score)).toBe(2)
    expect(r.score.melody.bars).toHaveLength(2)
    expect(r.score.rhythm[0]?.bars).toHaveLength(2)
    expect(r.score.extraMelodies[0]?.bars[0]).toEqual([{ p: 67, d: 8, tie: true }])
    expect(r.score.extraMelodies[0]?.bars[1]).toEqual([{ p: 67, d: 4 }])

    const p = stepInsertPercHit(r.score, 'r1', { d: 4, syllable: 'ta' })
    expect(p.ok).toBe(true)
    if (!p.ok) return
    const p2 = stepInsertPercHit(p.score, 'r1', { d: 8 })
    expect(p2.ok).toBe(true)
    if (!p2.ok) return
    expect(p2.score.rhythm[0]?.bars[0]).toEqual([{ d: 4, syllable: 'ta' }, { d: 4 }])
    expect(p2.score.rhythm[0]?.bars[1]).toEqual([{ d: 4, rest: true }])
    expect(parseStoredScore(toStoredScore(p2.score)).ok).toBe(true)
  })
})

describe('quantizeLiveNotes & quantizeLivePercHits (pure Ring 0)', () => {
  // At 120 BPM: 1 quarter = 500ms, 1 eighth (2 ticks) = 250ms, 1 sixteenth (1 tick) = 125ms
  it('ignores out-of-range MIDI (<48 or >84), resolves polyphony highest-pitch-wins, and truncates overlaps', () => {
    const bars = quantizeLiveNotes(
      [
        { midi: 47, onMs: 0, offMs: 500 }, // ignored (<48)
        { midi: 85, onMs: 0, offMs: 500 }, // ignored (>84)
        { midi: 60, onMs: 0, offMs: 1000 }, // simultaneous with 67 -> 67 wins
        { midi: 67, onMs: 0, offMs: 1000 }, // truncated at 500ms by next note
        { midi: 66, onMs: 500, offMs: 1250 }, // F#4: 3 eighths (6 ticks), crosses barline in 2/4!
      ],
      { bpm: 120, timeSig: '2/4', key: 'C', gridTicks: 2 },
    )
    expect(bars).toHaveLength(2)
    expect(bars[0]).toEqual([
      { p: 67, d: 4 },
      { p: 65, d: 4, acc: 'sharp', tie: true },
    ])
    expect(bars[1]).toEqual([{ p: 65, d: 2, acc: 'sharp' }])
  })

  it('spells chromatic pitches accurately per key, inserts untied rests for gaps, and enforces 32-bar cap', () => {
    // Key F: Bb4 (70) is diatonic {p:71}; B4 (71) is {p:71, acc:'natural'}; Eb4 (63) is {p:64, acc:'flat'}
    const bars = quantizeLiveNotes(
      [
        { midi: 70, onMs: 500, offMs: 750 }, // after 1-beat rest
        { midi: 71, onMs: 750, offMs: 1000 },
        { midi: 63, onMs: 1000, offMs: 1500 },
      ],
      { bpm: 120, timeSig: '2/4', key: 'F', gridTicks: 2 },
    )
    expect(bars[0]).toEqual([
      { p: null, d: 4 },
      { p: 71, d: 2 },
      { p: 71, d: 2, acc: 'natural' },
    ])
    expect(bars[1]).toEqual([{ p: 64, d: 4, acc: 'flat' }])
    // Verify sounding pitches match input MIDI exactly
    const score = setKey(newScoreFromPreset('lop1', { bars: 2, timeSig: '2/4' }), 'F')
    expect(noteSoundingMidi(bars[0]?.[1] as never, score.key)).toBe(70)
    expect(noteSoundingMidi(bars[0]?.[2] as never, score.key)).toBe(71)
    expect(noteSoundingMidi(bars[1]?.[0] as never, score.key)).toBe(63)

    // 32-bar cap: events far in the future are capped at 32 bars
    const longBars = quantizeLiveNotes(
      Array.from({ length: 80 }, (_, i) => ({
        midi: 60 + (i % 2) * 4,
        onMs: i * 1000,
        offMs: i * 1000 + 500,
      })),
      { bpm: 120, timeSig: '2/4', key: 'C' },
    )
    expect(longBars.length).toBeLessThanOrEqual(MAX_SCORE_BARS)
    for (const bar of longBars) {
      expect(ticksUsed(bar)).toBeLessThanOrEqual(barCapacity('2/4'))
    }
  })

  it('quantizes live percussion hits onto grid with beat-aligned rests and 32-bar cap', () => {
    const bars = quantizeLivePercHits([{ onMs: 500 }, { onMs: 750 }, { onMs: 1000 }], {
      bpm: 120,
      timeSig: '2/4',
      gridTicks: 2,
    })
    expect(bars).toEqual([[{ d: 4, rest: true }, { d: 2 }, { d: 2 }], [{ d: 2 }]])
  })
})
