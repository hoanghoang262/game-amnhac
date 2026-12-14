import { MAX_SCORE_BARS } from '@vonhac/contracts'
import { newCreativeScore, setKey } from '@vonhac/core'
import { beforeEach, describe, expect, it } from 'vitest'
import { getEditor, loadScore, select, setTool, undo } from '@/entities/score'
import {
  getRecording,
  normalizeRecordedPitch,
  recordMidiNote,
  setRecording,
  toggleRecording,
} from './record'

describe('piano-record feature slice', () => {
  beforeEach(() => {
    setRecording(false)
    loadScore(newCreativeScore({ bars: 2, timeSig: '2/4' }), 'rec-test')
    setTool({ base: 4, dot: false, rest: false })
    select(null)
  })

  it('tracks recording toggle state cleanly', () => {
    expect(getRecording()).toBe(false)
    expect(toggleRecording()).toBe(true)
    expect(getRecording()).toBe(true)
    setRecording(false)
    expect(getRecording()).toBe(false)
  })

  it('ignores MIDI presses when recording is off', () => {
    expect(recordMidiNote(60)).toBeNull()
    expect(getEditor().score.melody.bars[0]).toEqual([])
  })

  it('fills consecutive bars, advances selection, and auto-appends a bar when full', () => {
    setRecording(true)

    // 2/4 has capacity 8 ticks -> two quarter notes (d=4) per bar
    expect(recordMidiNote(60)).toEqual({ bar: 0, index: 0 })
    expect(recordMidiNote(62)).toEqual({ bar: 0, index: 1 })
    expect(recordMidiNote(64)).toEqual({ bar: 1, index: 0 })
    expect(recordMidiNote(65)).toEqual({ bar: 1, index: 1 })

    expect(getEditor().score.melody.bars.length).toBe(2)
    expect(getEditor().selection).toEqual({ kind: 'note', bar: 1, index: 1 })

    // 5th quarter note should auto-append bar 2
    expect(recordMidiNote(67)).toEqual({ bar: 2, index: 0 })
    const { score, selection } = getEditor()
    expect(score.melody.bars.length).toBe(3)
    expect(score.melody.bars[0]).toEqual([
      { p: 60, d: 4 },
      { p: 62, d: 4 },
    ])
    expect(score.melody.bars[1]).toEqual([
      { p: 64, d: 4 },
      { p: 65, d: 4 },
    ])
    expect(score.melody.bars[2]).toEqual([{ p: 67, d: 4 }])
    expect(selection).toEqual({ kind: 'note', bar: 2, index: 0 })

    // Single undo reverts both the note and the auto-appended bar
    undo()
    expect(getEditor().score.melody.bars.length).toBe(2)
  })

  it('respects tool.base and tool.dot durations', () => {
    loadScore(newCreativeScore({ bars: 1, timeSig: '3/4' }), 'rec-dot')
    setRecording(true)
    setTool({ base: 4, dot: true, rest: false }) // dotted quarter = 6 ticks

    expect(recordMidiNote(60)).toEqual({ bar: 0, index: 0 })
    expect(recordMidiNote(64)).toEqual({ bar: 0, index: 1 })
    // 6 + 6 = 12 (3/4 full); next dotted quarter appends bar 1
    expect(recordMidiNote(67)).toEqual({ bar: 1, index: 0 })

    expect(getEditor().score.melody.bars[0]).toEqual([
      { p: 60, d: 6 },
      { p: 64, d: 6 },
    ])
    expect(getEditor().score.melody.bars[1]).toEqual([{ p: 67, d: 6 }])

    // Switch to eighth notes (base: 2, dot: false)
    setTool({ base: 2, dot: false, rest: false })
    expect(recordMidiNote(69)).toEqual({ bar: 1, index: 1 })
    expect(getEditor().score.melody.bars[1]?.[1]).toEqual({ p: 69, d: 2 })
  })

  it('does not exceed MAX_SCORE_BARS when auto-appending', () => {
    loadScore(newCreativeScore({ bars: MAX_SCORE_BARS, timeSig: '2/4' }), 'rec-max')
    setRecording(true)
    setTool({ base: 8, dot: false, rest: false }) // half note fills a 2/4 bar completely

    for (let b = 0; b < MAX_SCORE_BARS; b++) {
      expect(recordMidiNote(60)).toEqual({ bar: b, index: 0 })
    }
    expect(getEditor().score.melody.bars.length).toBe(MAX_SCORE_BARS)
    // Next note cannot append past MAX_SCORE_BARS
    expect(recordMidiNote(62)).toBeNull()
    expect(getEditor().score.melody.bars.length).toBe(MAX_SCORE_BARS)
  })

  it('preserves full 48..84 chromatic range and folds only outside C3..C6', () => {
    expect(normalizeRecordedPitch(60)).toBe(60)
    expect(normalizeRecordedPitch(48)).toBe(48) // C3 kept intact
    expect(normalizeRecordedPitch(84)).toBe(84) // C6 kept intact
    expect(normalizeRecordedPitch(61)).toBe(61) // C#4 kept chromatic
    expect(normalizeRecordedPitch(36)).toBe(48) // C2 -> C3
    expect(normalizeRecordedPitch(96)).toBe(84) // C7 -> C6
    expect(normalizeRecordedPitch(Number.NaN)).toBeNull()
  })

  it('spells chromatic black keys according to score.key and splits across barlines with ties', () => {
    // Key of C: C#4 -> { p: 60, acc: 'sharp' }; C3 -> { p: 48 }; C6 -> { p: 84 }
    loadScore(newCreativeScore({ bars: 2, timeSig: '2/4' }), 'rec-chrom-c')
    setRecording(true)
    setTool({ base: 4, dot: false, rest: false })

    expect(recordMidiNote(61)).toEqual({ bar: 0, index: 0 })
    expect(recordMidiNote(48)).toEqual({ bar: 0, index: 1 })
    expect(recordMidiNote(84)).toEqual({ bar: 1, index: 0 })
    expect(getEditor().score.melody.bars[0]).toEqual([
      { p: 60, d: 4, acc: 'sharp' },
      { p: 48, d: 4 },
    ])
    expect(getEditor().score.melody.bars[1]).toEqual([{ p: 84, d: 4 }])

    // Half note (d=8) when bar 1 only has 4 ticks free -> splits across barline with tie!
    setTool({ base: 8, dot: false, rest: false })
    expect(recordMidiNote(66)).toEqual({ bar: 2, index: 0 })
    expect(getEditor().score.melody.bars[1]?.[1]).toEqual({
      p: 65,
      d: 4,
      acc: 'sharp',
      tie: true,
    })
    expect(getEditor().score.melody.bars[2]?.[0]).toEqual({ p: 65, d: 4, acc: 'sharp' })

    // Key of F: Bb4 (70) is in key (no explicit acc), B4 natural (71) gets acc: 'natural'
    loadScore(setKey(newCreativeScore({ bars: 1, timeSig: '2/4' }), 'F'), 'rec-chrom-f')
    setTool({ base: 4, dot: false, rest: false })
    expect(recordMidiNote(70)).toEqual({ bar: 0, index: 0 })
    expect(recordMidiNote(71)).toEqual({ bar: 0, index: 1 })
    expect(getEditor().score.melody.bars[0]).toEqual([
      { p: 71, d: 4 },
      { p: 71, d: 4, acc: 'natural' },
    ])
  })
})
