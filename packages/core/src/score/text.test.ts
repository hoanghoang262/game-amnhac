import { describe, expect, it } from 'vitest'
import { insertScoreNote, setLyric, setRhythmHit, toggleTie } from './edit'
import { newScoreFromPreset } from './presets'
import { must } from './testing'
import {
  distributeVietnameseLyrics,
  LYRIC_SKIP,
  rhythmSyllable,
  rowHasSyllables,
  setRowSyllables,
  setVerseText,
  verseText,
} from './text'

function three() {
  let s = newScoreFromPreset('lop3', { bars: 2, verses: 2 })
  s = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
  s = must(insertScoreNote(s, 0, 1, { p: null, d: 2 }))
  s = must(insertScoreNote(s, 0, 2, { p: 62, d: 2 }))
  s = must(insertScoreNote(s, 1, 0, { p: 64, d: 4 }))
  return s
}

describe('rhythm syllables', () => {
  it('names values the way the textbooks read them', () => {
    expect([16, 12, 8, 6, 4, 3, 2, 1].map((d) => rhythmSyllable(d))).toEqual([
      'ta-a-a-a',
      'ta-a-a',
      'ta-a',
      'ta-i',
      'ta',
      'ti',
      'ti',
      'ri',
    ])
    expect(rhythmSyllable(4, true)).toBe('um')
  })

  it('fills and clears a whole row', () => {
    let s = newScoreFromPreset('lop1', { bars: 2 })
    s = must(setRhythmHit(s, 'r1', 0, 0, { d: 4 }))
    s = must(setRhythmHit(s, 'r1', 1, 4, { d: 2 }))
    expect(rowHasSyllables(s, 'r1')).toBe(false)
    const on = setRowSyllables(s, 'r1', true)
    expect(rowHasSyllables(on, 'r1')).toBe(true)
    expect(on.rhythm[0]?.bars[0]?.[0]?.syllable).toBe('ta')
    expect(on.rhythm[0]?.bars[1]?.map((h) => h.syllable)).toEqual(['um', 'ti'])
    const off = setRowSyllables(on, 'r1', false)
    expect(rowHasSyllables(off, 'r1')).toBe(false)
    expect(off).toEqual(s)
  })
})

describe('verse text', () => {
  it('skips rests, round-trips with _ for gaps', () => {
    let s = three()
    s = must(setLyric(s, 0, 0, 0, 'Kìa'))
    s = must(setLyric(s, 1, 0, 0, 'bướm'))
    expect(verseText(s, 0)).toBe(`Kìa ${LYRIC_SKIP} bướm`)
    expect(verseText(s, 1)).toBe('')
    const r = setVerseText(s, 0, verseText(s, 0))
    expect(r.ok && r.score.melody.bars).toEqual(s.melody.bars)
  })

  it('replaces the whole verse and clears what the line does not reach', () => {
    let s = three()
    s = must(setLyric(s, 1, 0, 1, 'giữ'))
    s = must(setLyric(s, 1, 0, 0, 'cũ'))
    const r = setVerseText(s, 0, 'Con-cò bay xa')
    if (!r.ok) throw new Error('refused')
    expect(r.leftover).toBe(1)
    expect(r.score.melody.bars[0]?.[0]?.lyric).toEqual(['Con'])
    expect(r.score.melody.bars[0]?.[1]?.lyric).toBeUndefined()
    expect(r.score.melody.bars[0]?.[2]?.lyric).toEqual(['cò'])
    expect(r.score.melody.bars[1]?.[0]?.lyric).toEqual(['bay', 'giữ'])
    const cleared = setVerseText(r.score, 0, '')
    expect(cleared.ok && cleared.score.melody.bars[0]?.[0]?.lyric).toBeUndefined()
  })

  it('a tied note takes one syllable', () => {
    let s = newScoreFromPreset('lop3', { bars: 2 })
    s = must(insertScoreNote(s, 0, 0, { p: 60, d: 8 }))
    s = must(insertScoreNote(s, 1, 0, { p: 60, d: 4 }))
    s = must(insertScoreNote(s, 1, 1, { p: 62, d: 4 }))
    s = must(toggleTie(s, 0, 0))
    const r = setVerseText(s, 0, 'a b')
    if (!r.ok) throw new Error('refused')
    expect(r.score.melody.bars[1]?.[0]?.lyric).toBeUndefined()
    expect(r.score.melody.bars[1]?.[1]?.lyric).toEqual(['b'])
  })

  it('refuses a bad verse or an over-long word', () => {
    const s = three()
    expect(setVerseText(s, 2, 'a').ok).toBe(false)
    expect(setVerseText(s, 0, 'x'.repeat(30)).ok).toBe(false)
  })

  it('only enables showLyrics when at least one syllable is actually assigned to a slot', () => {
    let s = newScoreFromPreset('lop1', { bars: 1 })
    s = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    expect(s.showLyrics).toBe(false)
    const skipped = setVerseText(s, 0, '_ extra')
    expect(skipped.ok).toBe(true)
    if (skipped.ok) {
      expect(skipped.leftover).toBe(1)
      expect(skipped.score.showLyrics).toBe(false)
    }
    const assigned = setVerseText(s, 0, 'Đô')
    expect(assigned.ok && assigned.score.showLyrics).toBe(true)
  })
})

describe('distributeVietnameseLyrics', () => {
  it('distributes Vietnamese prose 1 word = 1 syllable across spaces/hyphens/newlines with _ skip', () => {
    const s = three()
    const r = distributeVietnameseLyrics(s, 0, 'Kìa\n_ bướm-vàng bay')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.assigned).toBe(2)
    expect(r.leftover).toBe(2)
    expect(r.score.showLyrics).toBe(true)
    expect(r.score.melody.bars[0]?.[0]?.lyric).toEqual(['Kìa'])
    expect(r.score.melody.bars[0]?.[2]?.lyric).toBeUndefined() // skipped by _
    expect(r.score.melody.bars[1]?.[0]?.lyric).toEqual(['bướm'])

    // Enforces MAX_SYLLABLE_LENGTH and verse bounds
    expect(distributeVietnameseLyrics(s, 0, 'a'.repeat(25)).ok).toBe(false)
    expect(distributeVietnameseLyrics(s, 5, 'Kìa').ok).toBe(false)
  })
})
