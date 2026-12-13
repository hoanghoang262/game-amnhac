import {
  barCapacity,
  isScoreDuration,
  isWrittenPitch,
  parseStoredScore,
  SCORE_TIME_SIGS,
  toStoredScore,
} from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import { insertScoreNote, setPickup } from './edit'
import { barCount, ticksUsed } from './model'
import { adaptMotifBar, getMotif, insertMotif, MOTIFS, type MotifId } from './motifs'
import { newScoreFromPreset } from './presets'
import { must } from './testing'

const EXPECTED_IDS: MotifId[] = [
  'buoc-len',
  'nhay-coc',
  'du-dua',
  'chim-hot',
  'song-vo',
  'khuc-vui',
  'tieng-chuong',
  'ket-em',
]

describe('motifs', () => {
  it('exposes the 8 curated 2-bar motifs with valid pitches and 2/4 durations', () => {
    expect(MOTIFS.map((m) => m.id)).toEqual(EXPECTED_IDS)
    for (const m of MOTIFS) {
      expect(getMotif(m.id)).toBe(m)
      expect(m.name.length).toBeGreaterThan(2)
      expect(m.bars).toHaveLength(2)
      for (const bar of m.bars) {
        expect(ticksUsed(bar)).toBe(8)
        for (const note of bar) {
          expect(isScoreDuration(note.d)).toBe(true)
          expect(note.p !== null && isWrittenPitch(note.p)).toBe(true)
        }
      }
    }
  })

  it('adapts every motif cleanly to 2/4, 3/4, and 4/4 without overflow', () => {
    for (const sig of SCORE_TIME_SIGS) {
      const cap = barCapacity(sig)
      for (const m of MOTIFS) {
        const s = newScoreFromPreset('lop1', { bars: 4, timeSig: sig })
        const out = must(insertMotif(s, m.id))
        expect(ticksUsed(out.melody.bars[0] ?? [])).toBe(cap)
        expect(ticksUsed(out.melody.bars[1] ?? [])).toBe(cap)
        expect(parseStoredScore(toStoredScore(out)).ok).toBe(true)
      }
    }
  })

  it('places into the first consecutive empty bar pair, and auto-appends when full', () => {
    let s = newScoreFromPreset('lop1', { bars: 4, timeSig: '2/4' })
    s = must(insertMotif(s, 'buoc-len'))
    expect(s.melody.bars[0]?.length).toBeGreaterThan(0)
    expect(s.melody.bars[1]?.length).toBeGreaterThan(0)
    expect(s.melody.bars[2]).toEqual([])
    // Second insert lands at bars 2..3
    s = must(insertMotif(s, 'ket-em'))
    expect(s.melody.bars[2]?.length).toBeGreaterThan(0)
    expect(s.melody.bars[3]).toEqual([{ p: 60, d: 8 }])
    // Third insert auto-appends 2 bars (bars 4..5)
    s = must(insertMotif(s, 'tieng-chuong'))
    expect(barCount(s)).toBe(6)
    expect(s.melody.bars[4]?.[0]?.p).toBe(72)
    expect(s.rhythm[0]?.bars).toHaveLength(6)
    expect(parseStoredScore(toStoredScore(s)).ok).toBe(true)
  })

  it('skips pickup bar, supports explicit startBar, and respects 32-bar limit', () => {
    let s = newScoreFromPreset('lop1', { bars: 4, timeSig: '2/4' })
    s = must(setPickup(s, 2))
    const out = must(insertMotif(s, 'du-dua'))
    expect(out.melody.bars[0]).toEqual([]) // pickup untouched
    expect(ticksUsed(out.melody.bars[1] ?? [])).toBe(8)
    expect(ticksUsed(out.melody.bars[2] ?? [])).toBe(8)

    expect(insertMotif(s, 'du-dua', 0)).toEqual({ ok: false, reason: 'invalid' })
    expect(insertMotif(s, 'du-dua', 99)).toEqual({ ok: false, reason: 'not-found' })

    // Explicit startBar at last bar appends 1 bar
    const atEnd = must(insertMotif(newScoreFromPreset('lop1', { bars: 2 }), 'ket-em', 1))
    expect(barCount(atEnd)).toBe(3)
    expect(atEnd.melody.bars[2]).toEqual([{ p: 60, d: 8 }])

    // 32 full bars cannot append
    let full = newScoreFromPreset('lop1', { bars: 32 })
    for (let b = 0; b < 32; b++) full = must(insertScoreNote(full, b, 0, { p: 60, d: 4 }))
    expect(insertMotif(full, 'buoc-len')).toEqual({ ok: false, reason: 'limit' })
  })

  it('never overwrites an occupied bar after an isolated empty bar; reuses trailing empty bar', () => {
    // [empty, occupied, occupied, occupied] -> must append at bars 4..5, preserving bar 1
    let s = newScoreFromPreset('lop1', { bars: 4, timeSig: '2/4' })
    s = must(insertScoreNote(s, 1, 0, { p: 72, d: 8 }))
    s = must(insertScoreNote(s, 2, 0, { p: 69, d: 8 }))
    s = must(insertScoreNote(s, 3, 0, { p: 67, d: 8 }))
    const appended = must(insertMotif(s, 'ket-em'))
    expect(barCount(appended)).toBe(6)
    expect(appended.melody.bars[0]).toEqual([])
    expect(appended.melody.bars[1]).toEqual([{ p: 72, d: 8 }])
    expect(appended.melody.bars[5]).toEqual([{ p: 60, d: 8 }])

    // [occupied, occupied, occupied, empty] -> reuses trailing bar 3 + appends bar 4
    let t = newScoreFromPreset('lop1', { bars: 4, timeSig: '2/4' })
    t = must(insertScoreNote(t, 0, 0, { p: 72, d: 8 }))
    t = must(insertScoreNote(t, 1, 0, { p: 69, d: 8 }))
    t = must(insertScoreNote(t, 2, 0, { p: 67, d: 8 }))
    const reused = must(insertMotif(t, 'ket-em'))
    expect(barCount(reused)).toBe(5)
    expect(reused.melody.bars[2]).toEqual([{ p: 67, d: 8 }])
    expect(reused.melody.bars[3]?.length).toBeGreaterThan(0)
    expect(reused.melody.bars[4]).toEqual([{ p: 60, d: 8 }])
  })

  it('adaptMotifBar handles smaller capacities safely without overflow', () => {
    const trimmed = adaptMotifBar(getMotif('buoc-len').bars[0], 4)
    expect(ticksUsed(trimmed)).toBe(4)
  })
})
