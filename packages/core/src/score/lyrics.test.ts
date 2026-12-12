import { describe, expect, it } from 'vitest'
import {
  addRhythmRow,
  insertScoreNote,
  setLyric,
  setLyricLine,
  setTempoWord,
  setVerses,
  toggleTie,
} from './edit'
import { isLyricSlot, lyricSlots, stepLyricSlot, summarizeBars } from './model'
import { newScoreFromPreset } from './presets'
import { must } from './testing'

const base = () => {
  let s = newScoreFromPreset('lop3', { bars: 3, rhythmRows: 0 })
  s = setVerses(s, 2)
  s = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
  s = must(insertScoreNote(s, 0, 1, { p: null, d: 4 }))
  s = must(insertScoreNote(s, 1, 0, { p: 62, d: 8 }))
  s = must(insertScoreNote(s, 2, 0, { p: 62, d: 8 }))
  return must(toggleTie(s, 1, 0)) // bar 2's note continues the tie
}

describe('lyrics', () => {
  it('slots skip rests and tie continuations; navigation steps over them', () => {
    const s = base()
    expect(lyricSlots(s)).toEqual([
      { bar: 0, index: 0 },
      { bar: 1, index: 0 },
    ])
    expect(isLyricSlot(s, 0, 1)).toBe(false)
    expect(isLyricSlot(s, 2, 0)).toBe(false)
    expect(stepLyricSlot(s, { bar: 0, index: 0 }, 1)).toEqual({ bar: 1, index: 0 })
    expect(stepLyricSlot(s, { bar: 1, index: 0 }, -1)).toEqual({ bar: 0, index: 0 })
    expect(stepLyricSlot(s, { bar: 1, index: 0 }, 1)).toBeNull()
    expect(stepLyricSlot(s, { bar: 0, index: 0 }, -1)).toBeNull()
    expect(stepLyricSlot(s, { bar: 0, index: 1 }, 1)).toEqual({ bar: 1, index: 0 }) // from a rest
  })
  it('setLyricLine splits on spaces and hyphens, skips rests, reports leftovers', () => {
    const s = base()
    const r = setLyricLine(s, 1, { bar: 0, index: 0 }, 'Con-chim  non hót')
    expect(r.ok && r.assigned).toBe(2)
    expect(r.ok && r.leftover).toBe(2)
    if (!r.ok) return
    expect(r.score.melody.bars[0]?.[0]?.lyric).toEqual([null, 'Con'])
    expect(r.score.melody.bars[1]?.[0]?.lyric).toEqual([null, 'chim'])
    expect(r.score.melody.bars[2]?.[0]?.lyric).toBeUndefined()
    expect(setLyricLine(s, 2, { bar: 0, index: 0 }, 'a')).toEqual({ ok: false, reason: 'invalid' })
    const keep = setLyric(s, 1, 0, 0, 'giữ')
    if (!keep.ok) throw new Error()
    const r2 = setLyricLine(keep.score, 0, { bar: 0, index: 0 }, 'x')
    expect(r2.ok && r2.score.melody.bars[1]?.[0]?.lyric).toEqual(['giữ'])
  })
})

describe('misc', () => {
  it('bar summary', () => {
    let s = newScoreFromPreset('lop3', { bars: 2 })
    s = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    const sum = summarizeBars(s)
    expect(sum[0]).toMatchObject({ fill: 0.5, hasMelody: true })
    expect(sum[1]).toMatchObject({ fill: 0, hasMelody: false, rows: [{ rowId: 'r1', has: false }] })
  })
  it('tempo word is capped and new rows use the default volume', () => {
    const s = newScoreFromPreset('lop3')
    expect(setTempoWord(s, 'x'.repeat(100)).tempoWord).toHaveLength(40)
    expect(must(addRhythmRow(s, 'vo-tay')).volumes.rows.r2).toBe(0.8)
  })
})
