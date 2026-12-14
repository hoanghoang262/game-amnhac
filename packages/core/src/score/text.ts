import { MAX_SYLLABLE_LENGTH, type RhythmHit, type Score } from '@vonhac/contracts'
import { lyricSlots } from './model'

/**
 * Text helpers of the classroom tool: rhythm syllables (ta / ti / ta-a, "um" for a rest) and a
 * whole verse of lyrics as one line of text. Pure.
 */

/** Word for an empty syllable slot inside a verse line (so later words stay on their notes). */
export const LYRIC_SKIP = '_'

/** The rhythm syllable read aloud for a value (sixteenths); rests say "um". */
export function rhythmSyllable(d: number, rest = false): string {
  if (rest) return 'um'
  if (d >= 16) return 'ta-a-a-a'
  if (d >= 12) return 'ta-a-a'
  if (d >= 8) return 'ta-a'
  if (d >= 6) return 'ta-i'
  if (d >= 4) return 'ta'
  if (d >= 2) return 'ti'
  return 'ri'
}

/** Does the row show syllables (any hit carries one)? */
export function rowHasSyllables(s: Score, rowId: string): boolean {
  const row = s.rhythm.find((r) => r.id === rowId)
  return !!row && row.bars.some((b) => b.some((h) => h.syllable !== undefined))
}

/** Write the standard syllable under every hit of a row (`on`), or remove them all. */
export function setRowSyllables(s: Score, rowId: string, on: boolean): Score {
  const fix = (h: RhythmHit): RhythmHit => {
    const { syllable: _old, ...rest } = h
    return on ? { ...rest, syllable: rhythmSyllable(h.d, h.rest === true) } : rest
  }
  return {
    ...s,
    rhythm: s.rhythm.map((r) =>
      r.id === rowId ? { ...r, bars: r.bars.map((b) => b.map(fix)) } : r,
    ),
  }
}

/** One verse as a line: syllables in slot order, `_` for an empty slot, trailing empties dropped. */
export function verseText(s: Score, verse: number): string {
  const words = lyricSlots(s).map(
    (r) => s.melody.bars[r.bar]?.[r.index]?.lyric?.[verse] ?? LYRIC_SKIP,
  )
  while (words.length > 0 && words[words.length - 1] === LYRIC_SKIP) words.pop()
  return words.join(' ')
}

export type VerseTextResult =
  | { ok: true; score: Score /** Words that found no note. */; leftover: number }
  | { ok: false }

/**
 * Replace a whole verse from a line of text: words split on spaces and hyphens, one per syllable
 * slot from the first note; `_` leaves a slot empty. Slots after the line are cleared.
 */
export function setVerseText(s: Score, verse: number, text: string): VerseTextResult {
  if (!Number.isInteger(verse) || verse < 0 || verse >= s.verses) return { ok: false }
  const words = text.split(/[\s-]+/).filter((w) => w !== '')
  if (words.some((w) => w.length > MAX_SYLLABLE_LENGTH)) return { ok: false }
  const slots = lyricSlots(s)
  const want = new Map<string, string | null>()
  slots.forEach((r, k) => {
    const w = words[k]
    want.set(`${r.bar}:${r.index}`, w === undefined || w === LYRIC_SKIP ? null : w)
  })
  const bars = s.melody.bars.map((bar, b) =>
    bar.map((n, i) => {
      const { lyric: old, ...rest } = n
      const ly = Array.from({ length: s.verses }, (_, v) => old?.[v] ?? null)
      ly[verse] = want.get(`${b}:${i}`) ?? null
      while (ly.length > 0 && ly[ly.length - 1] === null) ly.pop()
      return ly.length > 0 && n.p !== null ? { ...rest, lyric: ly } : rest
    }),
  )
  const wroteLyric = words.slice(0, slots.length).some((w) => w !== LYRIC_SKIP)
  return {
    ok: true,
    score: {
      ...s,
      melody: { ...s.melody, bars },
      showLyrics: wroteLyric ? true : s.showLyrics,
    },
    leftover: Math.max(0, words.length - slots.length),
  }
}

export type DistributeLyricsResult =
  | {
      ok: true
      score: Score
      /** Number of non-skip syllables written to note slots. */
      assigned: number
      /** Extra words beyond the available syllable slots. */
      leftover: number
    }
  | { ok: false }

/**
 * Distribute a Vietnamese lyric sentence across `lyricSlots(score)` for `verse`:
 * 1 word = 1 syllable (split on whitespace and hyphens), `_` skips a slot, sets `showLyrics: true`
 * whenever at least one syllable is written, and enforces `MAX_SYLLABLE_LENGTH`. Pure.
 */
export function distributeVietnameseLyrics(
  score: Score,
  verse: number,
  text: string,
): DistributeLyricsResult {
  if (!Number.isInteger(verse) || verse < 0 || verse >= score.verses) return { ok: false }
  const words = text
    .trim()
    .split(/[\s-]+/)
    .filter((w) => w !== '')
  if (words.some((w) => w.length > MAX_SYLLABLE_LENGTH)) return { ok: false }
  const slots = lyricSlots(score)
  const want = new Map<string, string | null>()
  let assigned = 0
  slots.forEach((r, k) => {
    const w = words[k]
    const val = w === undefined || w === LYRIC_SKIP ? null : w
    if (val !== null) assigned++
    want.set(`${r.bar}:${r.index}`, val)
  })
  const bars = score.melody.bars.map((bar, b) =>
    bar.map((n, i) => {
      const { lyric: old, ...rest } = n
      const ly = Array.from({ length: score.verses }, (_, v) => old?.[v] ?? null)
      ly[verse] = want.get(`${b}:${i}`) ?? null
      while (ly.length > 0 && ly[ly.length - 1] === null) ly.pop()
      return ly.length > 0 && n.p !== null ? { ...rest, lyric: ly } : rest
    }),
  )
  return {
    ok: true,
    score: {
      ...score,
      melody: { ...score.melody, bars },
      showLyrics: assigned > 0 ? true : score.showLyrics,
    },
    assigned,
    leftover: Math.max(0, words.length - slots.length),
  }
}
