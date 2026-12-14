import {
  type AccidentalKind,
  barCapacity,
  isWrittenPitch,
  type KeySig,
  MAX_WRITTEN_PITCH,
  type MelodyTrack,
  MIN_WRITTEN_PITCH,
  type RhythmHit,
  type Score,
  type ScoreNote,
  scoreBarCapacity,
} from '@vonhac/contracts'
import { midiToStep, stepToMidi } from '../music/staff'

/** Number of bars in the score (the pickup bar counts). */
export function barCount(s: Score): number {
  return s.melody.bars.length
}

export function hasPickup(s: Score): boolean {
  return s.pickupTicks > 0
}

/** Capacity of a bar in sixteenths (the pickup bar holds `pickupTicks`). */
export function capacityOf(s: Score, bar: number): number {
  return scoreBarCapacity(s, bar)
}

export function ticksUsed(items: readonly { d: number }[]): number {
  return items.reduce((sum, n) => sum + n.d, 0)
}

/** Absolute start tick of a bar (tick 0 = start of the first bar, which may be the pickup). */
export function barStartTick(s: Score, bar: number): number {
  let t = 0
  for (let i = 0; i < bar; i++) t += capacityOf(s, i)
  return t
}

/** Total length of all bars in sixteenths. */
export function scoreTotalTicks(s: Score): number {
  return barStartTick(s, barCount(s))
}

/** All melodic tracks in order: primary `'melody'` followed by every track in `extraMelodies`. */
export function allMelodyTracks(s: Score): MelodyTrack[] {
  return [
    { id: 'melody', instrument: s.melody.instrument, bars: s.melody.bars },
    ...s.extraMelodies,
  ]
}

/** Find a melodic track's bars by id (`'melody'` or an `extraMelodies` id), or null if missing. */
export function melodyTrackBars(s: Score, trackId: 'melody' | string): ScoreNote[][] | null {
  if (trackId === 'melody') return s.melody.bars
  return s.extraMelodies.find((m) => m.id === trackId)?.bars ?? null
}

/** Index of the last bar holding a note, a rest or a rhythm hit on any track, or -1. */
export function lastUsedBar(s: Score): number {
  for (let i = barCount(s) - 1; i >= 0; i--) {
    if ((s.melody.bars[i] ?? []).length > 0) return i
    if (s.extraMelodies.some((m) => (m.bars[i] ?? []).length > 0)) return i
    if (s.rhythm.some((r) => (r.bars[i] ?? []).length > 0)) return i
  }
  return -1
}

/** A rhythm-only piece: no melody item on any melodic track and at least one rhythm hit (not a rest). */
export function isRhythmOnly(s: Score): boolean {
  return (
    s.melody.bars.every((b) => b.length === 0) &&
    s.extraMelodies.every((m) => m.bars.every((b) => b.length === 0)) &&
    s.rhythm.some((r) => r.bars.some((b) => b.some((h) => !h.rest)))
  )
}

/** Start tick of each item in a bar, relative to the bar. */
export function startTicks(items: readonly { d: number }[]): number[] {
  const out: number[] = []
  let t = 0
  for (const it of items) {
    out.push(t)
    t += it.d
  }
  return out
}

export type NoteRef = { bar: number; index: number }

/**
 * The note a tie from (bar, index) in `bars` connects to: the next note of the bar, or (for the
 * last note of a full bar) the first note of the next bar. Nothing else: no skipping over empty
 * bars or gaps.
 */
export function nextNoteRefInBars(
  s: Pick<Score, 'timeSig' | 'pickupTicks'>,
  bars: readonly ScoreNote[][],
  bar: number,
  index: number,
): NoteRef | null {
  const here = bars[bar]
  if (!here || index < 0 || index >= here.length) return null
  if (index + 1 < here.length) return { bar, index: index + 1 }
  if (ticksUsed(here) === scoreBarCapacity(s, bar) && (bars[bar + 1] ?? []).length > 0) {
    return { bar: bar + 1, index: 0 }
  }
  return null
}

/**
 * The note a tie from (bar, index) connects to on the primary melody track.
 */
export function nextNoteRef(s: Score, bar: number, index: number): NoteRef | null {
  return nextNoteRefInBars(s, s.melody.bars, bar, index)
}

/** The note a tie from (bar, index) connects to on any melodic track (`'melody'` or extra id). */
export function nextNoteRefOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
): NoteRef | null {
  const bars = melodyTrackBars(s, trackId)
  return bars ? nextNoteRefInBars(s, bars, bar, index) : null
}

export function noteAt(s: Score, ref: NoteRef): ScoreNote | undefined {
  return s.melody.bars[ref.bar]?.[ref.index]
}

// ---- key signature and pitch ----

/** Accidental the key signature puts on a natural pitch class: F: B flat, G: F sharp, D: F and C sharp. */
export function keyAccidental(key: KeySig, midi: number): -1 | 0 | 1 {
  const pc = ((midi % 12) + 12) % 12
  if (key === 'F') return pc === 11 ? -1 : 0
  if (key === 'G') return pc === 5 ? 1 : 0
  if (key === 'D') return pc === 5 || pc === 0 ? 1 : 0
  return 0
}

/** Sounding MIDI of a written pitch: key signature applied, then transposed (semitones). */
export function soundingMidi(written: number, key: KeySig, transpose: number): number {
  return written + keyAccidental(key, written) + transpose
}

/** Semitone accidental applied to a note in `key`: explicit `acc` overrides the key signature. */
export function noteAccidentalSemitones(
  note: Pick<ScoreNote, 'p' | 'acc'>,
  key: KeySig,
): -1 | 0 | 1 {
  if (note.p === null) return 0
  if (note.acc === 'sharp') return 1
  if (note.acc === 'flat') return -1
  if (note.acc === 'natural') return 0
  return keyAccidental(key, note.p)
}

/** Sounding MIDI of a ScoreNote in `key` with optional `transpose`, or null for a rest. */
export function noteSoundingMidi(
  note: Pick<ScoreNote, 'p' | 'acc'>,
  key: KeySig,
  transpose = 0,
): number | null {
  if (note.p === null) return null
  return note.p + noteAccidentalSemitones(note, key) + transpose
}

/**
 * Deterministic chromatic spelling of a sounding MIDI pitch in `48..84` (`C3..C6`) for `key`:
 * 1. Diatonic match in `key` (no explicit `acc`)
 * 2. Explicit `'natural'` if `midi` is a white key altered by `key`
 * 3. Black key: `'flat'` for `key === 'F'`, `'sharp'` for `'C' | 'G' | 'D'`
 * Returns `null` if `midi` is not an integer in `MIN_WRITTEN_PITCH..MAX_WRITTEN_PITCH`.
 */
export function spellMidi(midi: number, key: KeySig): { p: number; acc?: AccidentalKind } | null {
  if (!Number.isInteger(midi) || midi < MIN_WRITTEN_PITCH || midi > MAX_WRITTEN_PITCH) return null
  for (const c of [midi, midi - 1, midi + 1]) {
    if (isWrittenPitch(c) && c + keyAccidental(key, c) === midi) {
      return { p: c }
    }
  }
  if (isWrittenPitch(midi)) return { p: midi, acc: 'natural' }
  if (key === 'F') return { p: midi + 1, acc: 'flat' }
  return { p: midi - 1, acc: 'sharp' }
}

/**
 * Respell a note from `fromKey` into `toKey` (with optional `transposeDelta` semitones),
 * preserving `d`, `tie`, and `lyric`. Returns `null` if the sounding pitch falls outside `48..84`.
 */
export function respellNote(
  note: ScoreNote,
  fromKey: KeySig,
  toKey: KeySig,
  transposeDelta = 0,
): ScoreNote | null {
  if (note.p === null) return { p: null, d: note.d }
  const sounding = noteSoundingMidi(note, fromKey, transposeDelta)
  if (sounding === null) return null
  const spelled = spellMidi(sounding, toKey)
  if (!spelled) return null
  const out: ScoreNote = { p: spelled.p, d: note.d }
  if (spelled.acc) out.acc = spelled.acc
  if (note.tie) out.tie = true
  if (note.lyric) out.lyric = [...note.lyric]
  return out
}

/** Key-signature glyphs in staff order: `step` is the staff step (E4 = 0). */
export function keySignatureGlyphs(key: KeySig): { kind: 'flat' | 'sharp'; step: number }[] {
  if (key === 'F') return [{ kind: 'flat', step: 4 }] // B4
  if (key === 'G') return [{ kind: 'sharp', step: 8 }] // F5
  if (key === 'D')
    return [
      { kind: 'sharp', step: 8 }, // F5
      { kind: 'sharp', step: 5 }, // C5
    ]
  return []
}

/** The pitch `steps` diatonic steps away (written pitches are naturals, the same in every key). */
export function stepPitch(midi: number, steps: number): number | null {
  const s = midiToStep(midi)
  return s === null ? null : stepToMidi(s + steps)
}

/** Beat length in sixteenths (quarter note). */
export const BEAT_TICKS = 4

/** Is this item a rest? (melody note or hit) */
export const isScoreRest = (n: ScoreNote | RhythmHit): boolean =>
  'p' in n ? n.p === null : n.rest === true

export { barCapacity }

/** Is the note at (bar, index) the continuation of a tie from the note before it? */
export function isTieContinuation(s: Score, bar: number, index: number): boolean {
  const prev: NoteRef | null =
    index > 0
      ? { bar, index: index - 1 }
      : bar > 0 && (s.melody.bars[bar - 1] ?? []).length > 0
        ? { bar: bar - 1, index: (s.melody.bars[bar - 1] as ScoreNote[]).length - 1 }
        : null
  if (!prev) return false
  const pn = noteAt(s, prev)
  const nx = nextNoteRef(s, prev.bar, prev.index)
  return !!pn?.tie && nx?.bar === bar && nx.index === index
}

/** Can this note carry a syllable? Pitched, and not the second half of a tie. */
export function isLyricSlot(s: Score, bar: number, index: number): boolean {
  const n = noteAt(s, { bar, index })
  return !!n && n.p !== null && !isTieContinuation(s, bar, index)
}

/** All notes that take a syllable, in order. */
export function lyricSlots(s: Score): NoteRef[] {
  const out: NoteRef[] = []
  for (let b = 0; b < s.melody.bars.length; b++) {
    for (let i = 0; i < (s.melody.bars[b] ?? []).length; i++) {
      if (isLyricSlot(s, b, i)) out.push({ bar: b, index: i })
    }
  }
  return out
}

/** The next (dir 1) or previous (dir -1) lyric slot after `from` (which need not be one), or null. */
export function stepLyricSlot(s: Score, from: NoteRef, dir: 1 | -1): NoteRef | null {
  const slots = lyricSlots(s)
  const key = (r: NoteRef) => r.bar * 1000 + r.index
  const f = key(from)
  if (dir === 1) return slots.find((r) => key(r) > f) ?? null
  for (let i = slots.length - 1; i >= 0; i--)
    if (key(slots[i] as NoteRef) < f) return slots[i] as NoteRef
  return null
}

/** Per-bar summary for the overview strip. */
export interface BarSummary {
  bar: number
  isPickup: boolean
  ticks: number
  /** Melody ticks used / capacity, 0..1. */
  fill: number
  hasMelody: boolean
  rows: { rowId: string; fill: number; has: boolean }[]
}

export function summarizeBars(s: Score): BarSummary[] {
  return s.melody.bars.map((notes, bar) => {
    const cap = capacityOf(s, bar)
    const maxMelodyTicks = Math.max(
      ticksUsed(notes),
      ...s.extraMelodies.map((m) => ticksUsed(m.bars[bar] ?? [])),
    )
    const hasMelody =
      notes.some((n) => n.p !== null) ||
      s.extraMelodies.some((m) => (m.bars[bar] ?? []).some((n) => n.p !== null))
    return {
      bar,
      isPickup: s.pickupTicks > 0 && bar === 0,
      ticks: cap,
      fill: Math.min(1, maxMelodyTicks / cap),
      hasMelody,
      rows: s.rhythm.map((r) => {
        const hits = r.bars[bar] ?? []
        return {
          rowId: r.id,
          fill: Math.min(1, ticksUsed(hits) / cap),
          has: hits.some((h) => !h.rest),
        }
      }),
    }
  })
}
