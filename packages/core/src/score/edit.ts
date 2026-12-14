import {
  type AccidentalKind,
  barCapacity,
  type ColumnGrid,
  DEFAULT_VOLUME,
  type DecorSticker,
  type DecorStroke,
  type DecorTheme,
  type DraftSurface,
  defaultScoreDecor,
  isAccidentalKind,
  isColumnGrid,
  isDecorColor,
  isDecorCoord,
  isDecorId,
  isDecorStickerKind,
  isMelodyInstrument,
  isScoreDuration,
  isWrittenPitch,
  type KeySig,
  MAX_DECOR_POINTS_PER_STROKE,
  MAX_DECOR_STICKER_ROT,
  MAX_DECOR_STICKER_SCALE,
  MAX_DECOR_STICKERS,
  MAX_DECOR_STROKE_WIDTH,
  MAX_DECOR_STROKES,
  MAX_EXTRA_MELODIES,
  MAX_LINE_BARS,
  MAX_RHYTHM_ROWS,
  MAX_SCORE_BARS,
  MAX_SCORE_BPM,
  MAX_SYLLABLE_LENGTH,
  MAX_TRANSPOSE,
  MAX_WRITTEN_PITCH,
  type MelodyInstrument,
  type MelodyTrack,
  MIN_DECOR_STICKER_ROT,
  MIN_DECOR_STICKER_SCALE,
  MIN_DECOR_STROKE_WIDTH,
  MIN_SCORE_BPM,
  MIN_TRANSPOSE,
  MIN_WRITTEN_PITCH,
  type PercId,
  type RhythmHit,
  type RhythmRow,
  type Score,
  type ScoreNote,
  type ScorePreset,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  barCount,
  capacityOf,
  hasPickup,
  lastUsedBar,
  lyricSlots,
  melodyTrackBars,
  type NoteRef,
  nextNoteRefInBars,
  noteSoundingMidi,
  respellNote,
  startTicks,
  stepPitch,
  ticksUsed,
} from './model'
import { isValueAllowed, PRESETS } from './presets'

/** Why an edit was refused. */
export type ScoreRefusal =
  | 'full' // would overflow the bar
  | 'invalid' // bad argument (pitch, duration, index, nothing to do)
  | 'not-found' // bar / note / row does not exist
  | 'limit' // 32 bars, 3 rows
  | 'not-allowed' // value / time signature / tie not allowed by the preset
  | 'range' // pitch out of A3..G5
  | 'overflow' // existing content would not fit after the change
  | 'not-empty'
export type ScoreResult = { ok: true; score: Score } | { ok: false; reason: ScoreRefusal }

const ok = (score: Score): ScoreResult => ({ ok: true, score: normalize(score) })
const refuse = (reason: ScoreRefusal): ScoreResult => ({ ok: false, reason })

/** A note to place. */
export interface NewNote {
  p: number | null
  d: number
  acc?: AccidentalKind
  tie?: true
  lyric?: (string | null)[]
}

const cleanNote = (n: ScoreNote, verses: number): ScoreNote => {
  const out: ScoreNote = { p: n.p, d: n.d }
  if (n.p !== null && n.acc !== undefined) out.acc = n.acc
  if (n.p !== null && n.tie) out.tie = true
  if (n.p !== null && n.lyric) {
    const ly = n.lyric.slice(0, verses)
    while (ly.length > 0 && ly[ly.length - 1] === null) ly.pop()
    if (ly.length > 0) out.lyric = ly
  }
  return out
}

function normalizeNoteBars(
  s: Pick<Score, 'timeSig' | 'pickupTicks' | 'verses' | 'key'>,
  rawBars: readonly ScoreNote[][],
): ScoreNote[][] {
  const bars = rawBars.map((b) => b.map((n) => cleanNote(n, s.verses)))
  for (let b = 0; b < bars.length; b++) {
    const bar = bars[b] as ScoreNote[]
    for (let i = 0; i < bar.length; i++) {
      const n = bar[i] as ScoreNote
      if (n.lyric && n.lyric.length > s.verses) n.lyric = n.lyric.slice(0, s.verses)
      if (!n.tie) continue
      const next = nextNoteRefInBars(s, bars, b, i)
      const target = next ? bars[next.bar]?.[next.index] : undefined
      const curSound = noteSoundingMidi(n, s.key, 0)
      const nextSound = target ? noteSoundingMidi(target, s.key, 0) : null
      if (!target || curSound === null || nextSound !== curSound) delete n.tie
    }
  }
  return bars
}

function reconcileLineBars(lineBars: readonly number[], targetNormal: number): number[] {
  const next: number[] = []
  let rem = Math.max(1, targetNormal)
  for (let i = 0; i < lineBars.length && rem > 0; i++) {
    const raw = Math.max(1, Math.min(MAX_LINE_BARS, Math.round(lineBars[i] ?? 1)))
    if (i === lineBars.length - 1) {
      // Absorb small +1/-1 edits on the final line up to MAX_LINE_BARS, then chunk any excess into 4s
      const first = Math.min(MAX_LINE_BARS, rem)
      next.push(first)
      rem -= first
      while (rem > 0) {
        const chunk = Math.min(4, rem)
        next.push(chunk)
        rem -= chunk
      }
    } else {
      const take = Math.min(raw, rem)
      next.push(take)
      rem -= take
    }
  }
  while (rem > 0) {
    const chunk = Math.min(4, rem)
    next.push(chunk)
    rem -= chunk
  }
  return next
}

/**
 * Invariants kept after every edit: ties point at a next note with the same pitch, rests carry no
 * tie or lyric, lyrics never exceed the verse count, row volumes match the rows, and optional
 * `lineBars` always sums to the normal bar count.
 */
export function normalize(s: Score): Score {
  const bars = normalizeNoteBars(s, s.melody.bars)
  const extraMelodies = s.extraMelodies.map((m) => ({
    ...m,
    bars: normalizeNoteBars(s, m.bars),
  }))
  const normCount = Math.max(1, bars.length - (s.pickupTicks > 0 ? 1 : 0))
  const out: Score = { ...s, melody: { ...s.melody, bars }, extraMelodies }
  if (s.lineBars !== undefined) {
    out.lineBars = reconcileLineBars(s.lineBars, normCount)
  }
  if (s.lineInstruments !== undefined) {
    const lineCount = (out.lineBars ?? effectiveLineBars(out)).length
    if (s.lineInstruments.length > lineCount) {
      out.lineInstruments = s.lineInstruments.slice(0, lineCount)
    }
  }
  return out
}

const setMelodyBar = (s: Score, bar: number, notes: ScoreNote[]): Score => ({
  ...s,
  melody: { ...s.melody, bars: s.melody.bars.map((b, i) => (i === bar ? notes : b)) },
})

const setTrackBar = (
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  notes: ScoreNote[],
): Score => {
  if (trackId === 'melody') return setMelodyBar(s, bar, notes)
  return {
    ...s,
    extraMelodies: s.extraMelodies.map((m) =>
      m.id === trackId ? { ...m, bars: m.bars.map((b, i) => (i === bar ? notes : b)) } : m,
    ),
  }
}

function explicitAccOffset(acc: AccidentalKind | undefined): -1 | 0 | 1 {
  return acc === 'sharp' ? 1 : acc === 'flat' ? -1 : 0
}

function checkNote(s: Score, n: NewNote): ScoreRefusal | null {
  if (n.p !== null) {
    if (!isWrittenPitch(n.p)) {
      return Number.isInteger(n.p) && (n.p < MIN_WRITTEN_PITCH || n.p > MAX_WRITTEN_PITCH)
        ? 'range'
        : 'invalid'
    }
    if (n.acc !== undefined) {
      if (!isAccidentalKind(n.acc)) return 'invalid'
      const sounded = n.p + explicitAccOffset(n.acc)
      if (sounded < MIN_WRITTEN_PITCH || sounded > MAX_WRITTEN_PITCH) return 'range'
    }
  } else if (n.acc !== undefined) {
    return 'invalid'
  }
  if (!isScoreDuration(n.d)) return 'invalid'
  if (!isValueAllowed(s.preset, n.d, n.p === null)) return 'not-allowed'
  if (n.tie && n.p !== null && !PRESETS[s.preset].ties) return 'not-allowed'
  return null
}

// ---- melody & multi-track melodies ----

export function insertNoteOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
  note: NewNote,
): ScoreResult {
  const bars = melodyTrackBars(s, trackId)
  const notes = bars?.[bar]
  if (!notes || !Number.isInteger(index) || index < 0 || index > notes.length) {
    return refuse('not-found')
  }
  const bad = checkNote(s, note)
  if (bad) return refuse(bad)
  if (ticksUsed(notes) + note.d > capacityOf(s, bar)) return refuse('full')
  return ok(setTrackBar(s, trackId, bar, [...notes.slice(0, index), note, ...notes.slice(index)]))
}

/** Insert a note at a tick on any melodic track (`'melody'` or an `extraMelodies` track id). */
export function placeNoteOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  tick: number,
  note: NewNote,
): ScoreResult {
  const bars = melodyTrackBars(s, trackId)
  const notes = bars?.[bar]
  if (!notes) return refuse('not-found')
  const starts = startTicks(notes)
  let index = 0
  for (const st of starts) if (st < tick) index++
  return insertNoteOnTrack(s, trackId, bar, index, note)
}

export function replaceNoteOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
  note: NewNote,
): ScoreResult {
  const bars = melodyTrackBars(s, trackId)
  const notes = bars?.[bar]
  const old = notes?.[index]
  if (!notes || !old) return refuse('not-found')
  const bad = checkNote(s, note)
  if (bad) return refuse(bad)
  if (ticksUsed(notes) - old.d + note.d > capacityOf(s, bar)) return refuse('full')
  const next: ScoreNote = { ...note }
  if (note.lyric === undefined && old.lyric) next.lyric = old.lyric
  return ok(
    setTrackBar(
      s,
      trackId,
      bar,
      notes.map((n, i) => (i === index ? next : n)),
    ),
  )
}

export function removeNoteOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
): ScoreResult {
  const bars = melodyTrackBars(s, trackId)
  const notes = bars?.[bar]
  if (!notes?.[index]) return refuse('not-found')
  return ok(
    setTrackBar(
      s,
      trackId,
      bar,
      notes.filter((_, i) => i !== index),
    ),
  )
}

export function setNoteDurationOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
  d: number,
): ScoreResult {
  const old = melodyTrackBars(s, trackId)?.[bar]?.[index]
  if (!old) return refuse('not-found')
  return replaceNoteOnTrack(s, trackId, bar, index, { ...old, d })
}

/** Set a note's written MIDI pitch on any melodic track (clears tie and explicit acc, keeps lyric). */
export function moveNotePitchOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
  midi: number,
): ScoreResult {
  const old = melodyTrackBars(s, trackId)?.[bar]?.[index]
  if (!old) return refuse('not-found')
  const { tie: _t, acc: _a, ...rest } = old
  return replaceNoteOnTrack(s, trackId, bar, index, { ...rest, p: midi })
}

/** Move a note up (+) or down (-) by diatonic steps on any melodic track (clears acc and tie). */
export function stepNotePitchOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
  steps: number,
  range: { min: number; max: number } = { min: MIN_WRITTEN_PITCH, max: MAX_WRITTEN_PITCH },
): ScoreResult {
  const old = melodyTrackBars(s, trackId)?.[bar]?.[index]
  if (!old) return refuse('not-found')
  if (old.p === null || !Number.isInteger(steps) || steps === 0) return refuse('invalid')
  const p = stepPitch(old.p, steps)
  if (p === null) return refuse('invalid')
  if (p < range.min || p > range.max) return refuse('range')
  return moveNotePitchOnTrack(s, trackId, bar, index, p)
}

/** Set or clear an explicit accidental on any melodic track; refuses rests ('invalid') and out-of-range C6+♯ / C3+♭ ('range'). */
export function setNoteAccidentalOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
  acc: AccidentalKind | undefined,
): ScoreResult {
  const bars = melodyTrackBars(s, trackId)
  const notes = bars?.[bar]
  const old = notes?.[index]
  if (!bars || !notes || !old) return refuse('not-found')
  if (old.p === null) return refuse('invalid')
  if (acc !== undefined) {
    if (!isAccidentalKind(acc)) return refuse('invalid')
    const sounded = old.p + explicitAccOffset(acc)
    if (sounded < MIN_WRITTEN_PITCH || sounded > MAX_WRITTEN_PITCH) return refuse('range')
  }
  const { acc: _oldAcc, ...base } = old
  const next: ScoreNote = acc === undefined ? base : { ...base, acc }
  return ok(
    setTrackBar(
      s,
      trackId,
      bar,
      notes.map((n, i) => (i === index ? next : n)),
    ),
  )
}

/** Set or clear an explicit accidental on a note (defaults to primary `'melody'` track). */
export function setNoteAccidental(
  s: Score,
  ref: NoteRef,
  acc: AccidentalKind | undefined,
  trackId: 'melody' | string = 'melody',
): ScoreResult {
  return setNoteAccidentalOnTrack(s, trackId, ref.bar, ref.index, acc)
}

/** Tie a note to the next one on any melodic track (same sounding pitch in key required), or remove the tie. */
export function toggleTieOnTrack(
  s: Score,
  trackId: 'melody' | string,
  bar: number,
  index: number,
): ScoreResult {
  const bars = melodyTrackBars(s, trackId)
  const notes = bars?.[bar]
  const old = notes?.[index]
  if (!bars || !notes || !old) return refuse('not-found')
  if (old.p === null) return refuse('invalid')
  if (old.tie) {
    const { tie: _t, ...rest } = old
    return ok(
      setTrackBar(
        s,
        trackId,
        bar,
        notes.map((n, i) => (i === index ? rest : n)),
      ),
    )
  }
  if (!PRESETS[s.preset].ties) return refuse('not-allowed')
  const next = nextNoteRefInBars(s, bars, bar, index)
  const target = next ? bars[next.bar]?.[next.index] : undefined
  const curSound = noteSoundingMidi(old, s.key, 0)
  const nextSound = target ? noteSoundingMidi(target, s.key, 0) : null
  if (!target || curSound === null || nextSound !== curSound) return refuse('invalid')
  return ok(
    setTrackBar(
      s,
      trackId,
      bar,
      notes.map((n, i) => (i === index ? { ...n, tie: true } : n)),
    ),
  )
}

/** Clear one bar on a melodic track (`'melody'` or extra id) or on a rhythm row. */
export function clearTrackBar(s: Score, trackId: 'melody' | string, bar: number): ScoreResult {
  const mBars = melodyTrackBars(s, trackId)
  if (mBars) {
    if (!mBars[bar]) return refuse('not-found')
    return ok(setTrackBar(s, trackId, bar, []))
  }
  const row = s.rhythm.find((r) => r.id === trackId)
  if (!row?.bars[bar]) return refuse('not-found')
  return ok(
    mapRows(s, (r) =>
      r.id === trackId ? { ...r, bars: r.bars.map((b, i) => (i === bar ? [] : b)) } : r,
    ),
  )
}

/** Add an extra simultaneous melodic track (id `m2`, `m3`, ...) up to `MAX_EXTRA_MELODIES`. */
export function addMelodyTrack(s: Score, instrument: MelodyInstrument): ScoreResult {
  if (!isMelodyInstrument(instrument)) return refuse('invalid')
  if (s.extraMelodies.length >= MAX_EXTRA_MELODIES) return refuse('limit')
  let n = 2
  while (s.extraMelodies.some((m) => m.id === `m${n}`) || s.rhythm.some((r) => r.id === `m${n}`)) {
    n++
  }
  const id = `m${n}`
  const track: MelodyTrack = {
    id,
    instrument,
    bars: Array.from({ length: barCount(s) }, () => []),
  }
  return ok({
    ...s,
    extraMelodies: [...s.extraMelodies, track],
    volumes: { ...s.volumes, rows: { ...s.volumes.rows, [id]: DEFAULT_VOLUME } },
  })
}

/** Remove an extra melodic track and its volume entry (primary `'melody'` cannot be removed). */
export function removeMelodyTrack(s: Score, trackId: string): ScoreResult {
  if (trackId === 'melody') return refuse('invalid')
  if (!s.extraMelodies.some((m) => m.id === trackId)) return refuse('not-found')
  const { [trackId]: _gone, ...rows } = s.volumes.rows
  return ok({
    ...s,
    extraMelodies: s.extraMelodies.filter((m) => m.id !== trackId),
    volumes: { ...s.volumes, rows },
  })
}

/** Change the instrument timbre of the primary melody (`'melody'`) or any extra melody track. */
export function setMelodyTrackInstrument(
  s: Score,
  trackId: 'melody' | string,
  instrument: MelodyInstrument,
): ScoreResult {
  if (!isMelodyInstrument(instrument)) return refuse('invalid')
  if (trackId === 'melody') return ok({ ...s, melody: { ...s.melody, instrument } })
  if (!s.extraMelodies.some((m) => m.id === trackId)) return refuse('not-found')
  return ok({
    ...s,
    extraMelodies: s.extraMelodies.map((m) => (m.id === trackId ? { ...m, instrument } : m)),
  })
}

export function insertScoreNote(s: Score, bar: number, index: number, note: NewNote): ScoreResult {
  return insertNoteOnTrack(s, 'melody', bar, index, note)
}

/** Insert at a tick of the bar: after every note that starts before `tick` (inside a note: after it). */
export function insertScoreNoteAtTick(
  s: Score,
  bar: number,
  tick: number,
  note: NewNote,
): ScoreResult {
  return placeNoteOnTrack(s, 'melody', bar, tick, note)
}

/** Replace a note; the lyric of a replaced pitched note is kept unless the new one brings its own. */
export function replaceScoreNote(s: Score, bar: number, index: number, note: NewNote): ScoreResult {
  return replaceNoteOnTrack(s, 'melody', bar, index, note)
}

export function deleteScoreNote(s: Score, bar: number, index: number): ScoreResult {
  return removeNoteOnTrack(s, 'melody', bar, index)
}

export function setDuration(s: Score, bar: number, index: number, d: number): ScoreResult {
  return setNoteDurationOnTrack(s, 'melody', bar, index, d)
}

export function setScorePitch(s: Score, bar: number, index: number, p: number): ScoreResult {
  return moveNotePitchOnTrack(s, 'melody', bar, index, p)
}

/** Move a note up (+) or down (-) by diatonic steps; the written scale is the naturals in every key. */
export function movePitch(s: Score, bar: number, index: number, steps: number): ScoreResult {
  return stepNotePitchOnTrack(s, 'melody', bar, index, steps)
}

/** Tie a note to the next one (same pitch required), or remove the tie. */
export function toggleTie(s: Score, bar: number, index: number): ScoreResult {
  return toggleTieOnTrack(s, 'melody', bar, index)
}

/** Set (or clear with null / blank) one syllable of one verse. Rests carry no lyric. */
export function setLyric(
  s: Score,
  bar: number,
  index: number,
  verse: number,
  text: string | null,
): ScoreResult {
  const old = s.melody.bars[bar]?.[index]
  if (!old) return refuse('not-found')
  if (old.p === null || !Number.isInteger(verse) || verse < 0 || verse >= s.verses) {
    return refuse('invalid')
  }
  const t = text === null ? null : text.trim()
  if (t !== null && t.length > MAX_SYLLABLE_LENGTH) return refuse('invalid')
  const ly = Array.from({ length: s.verses }, (_, v) => old.lyric?.[v] ?? null)
  ly[verse] = t === '' ? null : t
  const showLyrics = t !== null && t !== '' ? true : s.showLyrics
  return ok({
    ...setMelodyBar(
      s,
      bar,
      (s.melody.bars[bar] as ScoreNote[]).map((n, i) => (i === index ? { ...n, lyric: ly } : n)),
    ),
    showLyrics,
  })
}

// ---- rhythm rows ----

const mapRows = (s: Score, f: (r: RhythmRow) => RhythmRow): Score => ({
  ...s,
  rhythm: s.rhythm.map(f),
})

export function addRhythmRow(s: Score, instrument: PercId): ScoreResult {
  if (s.rhythm.length >= MAX_RHYTHM_ROWS) return refuse('limit')
  let n = 1
  while (s.rhythm.some((r) => r.id === `r${n}`) || s.extraMelodies.some((m) => m.id === `r${n}`)) {
    n++
  }
  const id = `r${n}`
  return ok({
    ...s,
    rhythm: [...s.rhythm, { id, instrument, bars: Array.from({ length: barCount(s) }, () => []) }],
    volumes: { ...s.volumes, rows: { ...s.volumes.rows, [id]: DEFAULT_VOLUME } },
  })
}

export function removeRhythmRow(s: Score, rowId: string): ScoreResult {
  if (!s.rhythm.some((r) => r.id === rowId)) return refuse('not-found')
  const { [rowId]: _gone, ...rows } = s.volumes.rows
  return ok({
    ...s,
    rhythm: s.rhythm.filter((r) => r.id !== rowId),
    volumes: { ...s.volumes, rows },
  })
}

export function clearRhythmRow(s: Score, rowId: string): ScoreResult {
  if (!s.rhythm.some((r) => r.id === rowId)) return refuse('not-found')
  return ok(mapRows(s, (r) => (r.id === rowId ? { ...r, bars: r.bars.map(() => []) } : r)))
}

export function setRowInstrument(s: Score, rowId: string, instrument: PercId): ScoreResult {
  if (!s.rhythm.some((r) => r.id === rowId)) return refuse('not-found')
  return ok(mapRows(s, (r) => (r.id === rowId ? { ...r, instrument } : r)))
}

/** Fill [from, to) with rests aligned to their own length (so beams and beats stay readable). */
function restRuns(from: number, to: number): RhythmHit[] {
  const out: RhythmHit[] = []
  let t = from
  while (t < to) {
    const d = [16, 8, 4, 2, 1].find((x) => t % x === 0 && t + x <= to) as number
    out.push({ d, rest: true })
    t += d
  }
  return out
}

interface Entry {
  start: number
  hit: RhythmHit
}

function rebuild(entries: Entry[]): RhythmHit[] {
  const sorted = [...entries].sort((a, b) => a.start - b.start)
  const out: RhythmHit[] = []
  let cursor = 0
  for (const e of sorted) {
    if (e.start > cursor) out.push(...restRuns(cursor, e.start))
    out.push(e.hit)
    cursor = e.start + e.hit.d
  }
  return out
}

function entriesOf(hits: readonly RhythmHit[]): Entry[] {
  const starts = startTicks(hits)
  return hits.map((hit, i) => ({ start: starts[i] as number, hit }))
}

function editRowBar(
  s: Score,
  rowId: string,
  bar: number,
  f: (entries: Entry[], cap: number) => RhythmHit[] | ScoreRefusal,
): ScoreResult {
  const row = s.rhythm.find((r) => r.id === rowId)
  const hits = row?.bars[bar]
  if (!row || !hits) return refuse('not-found')
  const res = f(entriesOf(hits), capacityOf(s, bar))
  if (typeof res === 'string') return refuse(res)
  return ok(
    mapRows(s, (r) =>
      r.id === rowId ? { ...r, bars: r.bars.map((b, i) => (i === bar ? res : b)) } : r,
    ),
  )
}

/**
 * Put a hit (or a rest) at an exact tick of a row's bar. Whatever it overlaps is removed; gaps
 * before it become rests, so the row stays aligned to the bar's ticks.
 */
export function setRhythmHit(
  s: Score,
  rowId: string,
  bar: number,
  tick: number,
  hit: RhythmHit,
): ScoreResult {
  if (!Number.isInteger(tick) || tick < 0 || !isScoreDuration(hit.d)) return refuse('invalid')
  if (!isValueAllowed(s.preset, hit.d, hit.rest === true)) return refuse('not-allowed')
  return editRowBar(s, rowId, bar, (entries, cap) => {
    if (tick + hit.d > cap) return 'full'
    const kept = entries.filter((e) => e.start + e.hit.d <= tick || e.start >= tick + hit.d)
    return rebuild([...kept, { start: tick, hit: { ...hit } }])
  })
}

/** Remove the hit that covers `tick` (nothing there: refused as 'not-found'). */
export function clearRhythmHit(s: Score, rowId: string, bar: number, tick: number): ScoreResult {
  return editRowBar(s, rowId, bar, (entries) => {
    const target = entries.find((e) => tick >= e.start && tick < e.start + e.hit.d)
    if (!target) return 'not-found'
    const rest = rebuild(entries.filter((e) => e !== target))
    while (rest.length > 0 && (rest[rest.length - 1] as RhythmHit).rest) rest.pop()
    return rest.every((h) => h.rest) ? [] : rest
  })
}

// ---- bars ----

const normalBars = (s: Score) => barCount(s) - (hasPickup(s) ? 1 : 0)

/** Insert an empty bar at `at` (default: the end) in every melody track and rhythm row. */
export function addBar(s: Score, at: number = barCount(s)): ScoreResult {
  if (normalBars(s) >= MAX_SCORE_BARS) return refuse('limit')
  const min = hasPickup(s) ? 1 : 0
  if (!Number.isInteger(at) || at < min || at > barCount(s)) return refuse('invalid')
  const ins = <T>(bars: T[][]): T[][] => [...bars.slice(0, at), [], ...bars.slice(at)]
  return ok({
    ...s,
    melody: { ...s.melody, bars: ins(s.melody.bars) },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: ins(m.bars) })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: ins(r.bars) })),
  })
}

export function removeBar(s: Score, bar: number): ScoreResult {
  if (!s.melody.bars[bar]) return refuse('not-found')
  if (hasPickup(s) && bar === 0) return refuse('invalid') // use setPickup(s, 0)
  if (normalBars(s) <= 1) return refuse('invalid')
  const del = <T>(bars: T[][]): T[][] => bars.filter((_, i) => i !== bar)
  return ok({
    ...s,
    melody: { ...s.melody, bars: del(s.melody.bars) },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: del(m.bars) })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: del(r.bars) })),
  })
}

export function clearBar(s: Score, bar: number): ScoreResult {
  if (!s.melody.bars[bar]) return refuse('not-found')
  const clr = <T>(bars: T[][]): T[][] => bars.map((b, i) => (i === bar ? [] : b))
  return ok({
    ...s,
    melody: { ...s.melody, bars: clr(s.melody.bars) },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: clr(m.bars) })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: clr(r.bars) })),
  })
}

/** Duplicate a normal bar right after itself (all melody tracks + every rhythm row). */
export function duplicateBar(s: Score, bar: number): ScoreResult {
  const srcMelody = s.melody.bars[bar]
  if (!srcMelody) return refuse('not-found')
  if (hasPickup(s) && bar === 0) return refuse('invalid')
  if (normalBars(s) >= MAX_SCORE_BARS) return refuse('limit')
  const cloneNote = (n: ScoreNote): ScoreNote => {
    const out: ScoreNote = { p: n.p, d: n.d }
    if (n.acc) out.acc = n.acc
    if (n.tie) out.tie = true
    if (n.lyric) out.lyric = [...n.lyric]
    return out
  }
  const cloneHit = (h: RhythmHit): RhythmHit => ({ ...h })
  const dupMelody = srcMelody.map(cloneNote)
  const at = bar + 1
  return ok({
    ...s,
    melody: {
      ...s.melody,
      bars: [...s.melody.bars.slice(0, at), dupMelody, ...s.melody.bars.slice(at)],
    },
    extraMelodies: s.extraMelodies.map((m) => {
      const dupNotes = (m.bars[bar] ?? []).map(cloneNote)
      return {
        ...m,
        bars: [...m.bars.slice(0, at), dupNotes, ...m.bars.slice(at)],
      }
    }),
    rhythm: s.rhythm.map((r) => {
      const dupHits = (r.bars[bar] ?? []).map(cloneHit)
      return {
        ...r,
        bars: [...r.bars.slice(0, at), dupHits, ...r.bars.slice(at)],
      }
    }),
  })
}

/** Set the pickup (anacrusis) length in sixteenths; 0 removes it (only while it is empty). */
export function setPickup(s: Score, ticks: number): ScoreResult {
  const cap = barCapacity(s.timeSig)
  if (!Number.isInteger(ticks) || ticks < 0 || ticks >= cap) return refuse('invalid')
  if (ticks === s.pickupTicks) return ok(s)
  if (ticks === 0) {
    const empty =
      (s.melody.bars[0] ?? []).length === 0 &&
      s.extraMelodies.every((m) => (m.bars[0] ?? []).length === 0) &&
      s.rhythm.every((r) => (r.bars[0] ?? []).length === 0)
    if (!empty) return refuse('not-empty')
    return ok({
      ...s,
      pickupTicks: 0,
      melody: { ...s.melody, bars: s.melody.bars.slice(1) },
      extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: m.bars.slice(1) })),
      rhythm: s.rhythm.map((r) => ({ ...r, bars: r.bars.slice(1) })),
    })
  }
  if (hasPickup(s)) {
    const fits =
      ticksUsed(s.melody.bars[0] ?? []) <= ticks &&
      s.extraMelodies.every((m) => ticksUsed(m.bars[0] ?? []) <= ticks) &&
      s.rhythm.every((r) => ticksUsed(r.bars[0] ?? []) <= ticks)
    if (!fits) return refuse('overflow')
    return ok({ ...s, pickupTicks: ticks })
  }
  return ok({
    ...s,
    pickupTicks: ticks,
    melody: { ...s.melody, bars: [[], ...s.melody.bars] },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: [[], ...m.bars] })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: [[], ...r.bars] })),
  })
}

// ---- song settings ----

/**
 * Change the time signature. Allowed by the preset only. Content is never cut or re-split: if any
 * bar (or the pickup) would no longer fit it is refused as 'overflow'; otherwise it is kept as is.
 */
export function setTimeSig(s: Score, timeSig: ScoreTimeSig): ScoreResult {
  if (timeSig === s.timeSig) return ok(s)
  if (!PRESETS[s.preset].timeSigs.includes(timeSig)) return refuse('not-allowed')
  const cap = barCapacity(timeSig)
  if (s.pickupTicks >= cap) return refuse('overflow')
  const next = { ...s, timeSig }
  for (let b = 0; b < barCount(s); b++) {
    const c = capacityOf(next, b)
    if (ticksUsed(s.melody.bars[b] ?? []) > c) return refuse('overflow')
    if (s.extraMelodies.some((m) => ticksUsed(m.bars[b] ?? []) > c)) return refuse('overflow')
    if (s.rhythm.some((r) => ticksUsed(r.bars[b] ?? []) > c)) return refuse('overflow')
  }
  return ok(next)
}

export const setKey = (s: Score, key: KeySig): Score => ({ ...s, key })
export const setPreset = (s: Score, preset: ScorePreset): Score => ({ ...s, preset })
export const setTitle = (s: Score, title: string): Score => ({ ...s, title: title.slice(0, 80) })
export const setTempoWord = (s: Score, word: string | undefined): Score => {
  const { tempoWord: _w, ...rest } = s
  return word ? { ...rest, tempoWord: word.slice(0, 40) } : rest
}
export const setBpm = (s: Score, bpm: number): Score => ({
  ...s,
  bpm: Math.max(MIN_SCORE_BPM, Math.min(MAX_SCORE_BPM, Math.round(bpm))),
})
export const setTranspose = (s: Score, semitones: number): Score => ({
  ...s,
  transpose: Math.max(MIN_TRANSPOSE, Math.min(MAX_TRANSPOSE, Math.round(semitones))),
})
export const setMelodyInstrument = (s: Score, instrument: MelodyInstrument): Score => ({
  ...s,
  melody: { ...s.melody, instrument },
})
/** Volume of the primary melody ('melody'), an extra melody track, or a rhythm row (its id), clamped to 0..1. */
export function setVolume(s: Score, target: 'melody' | string, v: number): Score {
  const vol = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0))
  if (target === 'melody') return { ...s, volumes: { ...s.volumes, melody: vol } }
  if (!s.rhythm.some((r) => r.id === target) && !s.extraMelodies.some((m) => m.id === target)) {
    return s
  }
  return { ...s, volumes: { ...s.volumes, rows: { ...s.volumes.rows, [target]: vol } } }
}
/** Number of verses; lyrics of dropped verses are removed. */
export function setVerses(s: Score, verses: 1 | 2 | 3): Score {
  return normalize({ ...s, verses })
}

// ---- display & creative decor ----

export const setShowLyrics = (s: Score, showLyrics: boolean): Score => ({ ...s, showLyrics })

export const setShowNoteNames = (s: Score, showNoteNames: boolean): Score => ({
  ...s,
  showNoteNames,
})

export const setShowHandSigns = (s: Score, showHandSigns: boolean): Score => ({
  ...s,
  showHandSigns,
})

export const setShowPercIcons = (s: Score, showPercIcons: boolean): Score => ({
  ...s,
  showPercIcons,
})

export const setHideMelodyBadge = (s: Score, hideMelodyBadge: boolean): Score => ({
  ...s,
  hideMelodyBadge,
})

/** Resolved normal bar counts per line (`Câu`), defaulting to chunks of `defaultPerLine` (4). */
export function effectiveLineBars(s: Score, defaultPerLine?: number): number[] {
  const norm = Math.max(1, normalBars(s))
  if (s.lineBars && s.lineBars.length > 0) {
    const sum = s.lineBars.reduce((a, b) => a + b, 0)
    if (sum === norm) return [...s.lineBars]
    return reconcileLineBars(s.lineBars, norm)
  }
  const step = Math.max(1, defaultPerLine ?? s.columnGrid ?? 4)
  const out: number[] = []
  let rem = norm
  while (rem > 0) {
    const take = Math.min(step, rem)
    out.push(take)
    rem -= take
  }
  return out
}

/** Half-open bar index range `[from, to)` (including pickup on line 0) for `lineIndex`. */
export function lineBarRange(
  s: Score,
  lineIndex: number,
  defaultPerLine?: number,
): { from: number; to: number; normalCount: number } | null {
  const lines = effectiveLineBars(s, defaultPerLine)
  if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= lines.length) return null
  const pickupOffset = hasPickup(s) ? 1 : 0
  let normalBefore = 0
  for (let i = 0; i < lineIndex; i++) normalBefore += lines[i] ?? 0
  const normalCount = lines[lineIndex] ?? 1
  const from = lineIndex === 0 ? 0 : pickupOffset + normalBefore
  const to = pickupOffset + normalBefore + normalCount
  return { from, to, normalCount }
}

/** Add 1 empty measure directly onto `lineIndex` (up to `MAX_LINE_BARS` on that line). */
export function addBarToLine(s: Score, lineIndex: number): ScoreResult {
  if (normalBars(s) >= MAX_SCORE_BARS) return refuse('limit')
  const lines = effectiveLineBars(s)
  if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= lines.length) {
    return refuse('not-found')
  }
  const curCount = lines[lineIndex] ?? 1
  if (curCount >= MAX_LINE_BARS) return refuse('limit')
  const range = lineBarRange(s, lineIndex)
  if (!range) return refuse('not-found')
  const ins = <T>(bars: T[][]): T[][] => [...bars.slice(0, range.to), [], ...bars.slice(range.to)]
  const nextLineBars = lines.map((c, idx) => (idx === lineIndex ? c + 1 : c))
  return ok({
    ...s,
    melody: { ...s.melody, bars: ins(s.melody.bars) },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: ins(m.bars) })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: ins(r.bars) })),
    lineBars: nextLineBars,
  })
}

/** Remove the last measure of `lineIndex` (if `lineIndex` has 1 bar and >1 lines exist, removes the line). */
export function removeBarFromLine(s: Score, lineIndex: number): ScoreResult {
  const lines = effectiveLineBars(s)
  if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= lines.length) {
    return refuse('not-found')
  }
  const curCount = lines[lineIndex] ?? 1
  if (curCount <= 1) {
    if (lines.length <= 1) return refuse('invalid')
    return removeLine(s, lineIndex)
  }
  const range = lineBarRange(s, lineIndex)
  if (!range) return refuse('not-found')
  const barToDelete = range.to - 1
  const del = <T>(bars: T[][]): T[][] => bars.filter((_, i) => i !== barToDelete)
  const nextLineBars = lines.map((c, idx) => (idx === lineIndex ? c - 1 : c))
  return ok({
    ...s,
    melody: { ...s.melody, bars: del(s.melody.bars) },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: del(m.bars) })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: del(r.bars) })),
    lineBars: nextLineBars,
  })
}

/** Append a new line (`Câu mới`) with `barsInLine` empty measures and optional per-line instrument. */
export function appendLine(
  s: Score,
  barsInLine = 4,
  instrument: MelodyInstrument | null = null,
): ScoreResult {
  const rem = MAX_SCORE_BARS - normalBars(s)
  if (rem <= 0) return refuse('limit')
  const count = Math.max(1, Math.min(MAX_LINE_BARS, Math.min(rem, Math.round(barsInLine))))
  const lines = effectiveLineBars(s)
  const emptyNotes = () => Array.from({ length: count }, () => [] as ScoreNote[])
  const emptyHits = () => Array.from({ length: count }, () => [] as RhythmHit[])
  const nextLineBars = [...lines, count]
  let nextLineInstruments = s.lineInstruments
  if (instrument !== null || s.lineInstruments !== undefined) {
    const base = Array.from(
      { length: lines.length },
      (_, i) => s.lineInstruments?.[i] ?? (s.hideMelodyBadge ? null : s.melody.instrument),
    )
    nextLineInstruments = [...base, instrument]
  }
  return ok({
    ...s,
    melody: { ...s.melody, bars: [...s.melody.bars, ...emptyNotes()] },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: [...m.bars, ...emptyNotes()] })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: [...r.bars, ...emptyHits()] })),
    lineBars: nextLineBars,
    ...(nextLineInstruments ? { lineInstruments: nextLineInstruments } : {}),
  })
}

/** Delete an entire line (`Câu`). When deleting the last remaining line, clears it to a clean 4-bar sheet. */
export function removeLine(s: Score, lineIndex: number): ScoreResult {
  const lines = effectiveLineBars(s)
  if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= lines.length) {
    return refuse('not-found')
  }
  if (lines.length <= 1) {
    return ok(clearCurrentMusicPage(s))
  }
  const range = lineBarRange(s, lineIndex)
  if (!range) return refuse('not-found')
  // Preserve pickup bar 0 if removing line 0 when a pickup exists
  const sliceFrom = lineIndex === 0 && hasPickup(s) ? 1 : range.from
  const dropRange = <T>(bars: T[][]): T[][] => [
    ...bars.slice(0, sliceFrom),
    ...bars.slice(range.to),
  ]
  const nextLineBars = lines.filter((_, i) => i !== lineIndex)
  const nextLineInstruments = s.lineInstruments
    ? s.lineInstruments.filter((_, i) => i !== lineIndex)
    : undefined
  const out: Score = {
    ...s,
    melody: { ...s.melody, bars: dropRange(s.melody.bars) },
    extraMelodies: s.extraMelodies.map((m) => ({ ...m, bars: dropRange(m.bars) })),
    rhythm: s.rhythm.map((r) => ({ ...r, bars: dropRange(r.bars) })),
    lineBars: nextLineBars,
  }
  if (nextLineInstruments) out.lineInstruments = nextLineInstruments
  return ok(out)
}

/** Assign or unassign (`null`) the melodic instrument of a specific line (`Câu`). */
export function setLineInstrument(
  s: Score,
  lineIndex: number,
  instrument: MelodyInstrument | null,
): ScoreResult {
  if (instrument !== null && !isMelodyInstrument(instrument)) return refuse('invalid')
  const lines = effectiveLineBars(s)
  if (!Number.isInteger(lineIndex) || lineIndex < 0 || lineIndex >= lines.length) {
    return refuse('not-found')
  }
  const base = Array.from(
    { length: lines.length },
    (_, i) => s.lineInstruments?.[i] ?? (s.hideMelodyBadge ? null : s.melody.instrument),
  )
  base[lineIndex] = instrument
  const anyAssigned = base.some((x) => x !== null)
  const nextPrimaryInst =
    instrument ?? base.find((x): x is MelodyInstrument => x !== null) ?? s.melody.instrument
  return ok({
    ...s,
    melody: { ...s.melody, instrument: nextPrimaryInst },
    lineBars: lines,
    lineInstruments: base,
    hideMelodyBadge: !anyAssigned && s.extraMelodies.length === 0,
  })
}

/** Reset the active music sheet cleanly to 4 empty bars without disturbing other workbook pages. */
export function clearCurrentMusicPage(s: Score): Score {
  const out: Score = {
    ...s,
    pickupTicks: 0,
    melody: { instrument: 'piano', bars: [[], [], [], []] },
    extraMelodies: [],
    rhythm: [],
    volumes: { melody: s.volumes.melody, rows: {} },
    showLyrics: false,
    hideMelodyBadge: true,
    decor: { ...s.decor, strokes: [], stickers: [] },
  }
  delete out.lineBars
  delete out.lineInstruments
  return normalize(out)
}

/** Set or clear the master column grid density (`3 | 4`, or `undefined` to clear). */
export function setColumnGrid(s: Score, grid: ColumnGrid | undefined): Score {
  if (grid === undefined) {
    const { columnGrid: _old, ...rest } = s
    return rest
  }
  if (!isColumnGrid(grid)) return s
  return { ...s, columnGrid: grid }
}

export const setDecorTheme = (s: Score, theme: DecorTheme): Score => ({
  ...s,
  decor: { ...s.decor, theme },
})

export function addDecorStroke(s: Score, stroke: DecorStroke): ScoreResult {
  if (s.decor.strokes.length >= MAX_DECOR_STROKES) return refuse('limit')
  if (
    !isDecorId(stroke.id) ||
    s.decor.strokes.some((x) => x.id === stroke.id) ||
    !isDecorColor(stroke.color) ||
    !Number.isFinite(stroke.width) ||
    stroke.width < MIN_DECOR_STROKE_WIDTH ||
    stroke.width > MAX_DECOR_STROKE_WIDTH ||
    !Array.isArray(stroke.points) ||
    stroke.points.length < 1 ||
    stroke.points.length > MAX_DECOR_POINTS_PER_STROKE
  ) {
    return refuse('invalid')
  }
  const points: [number, number][] = []
  for (const pt of stroke.points) {
    if (!Array.isArray(pt) || pt.length !== 2 || !isDecorCoord(pt[0]) || !isDecorCoord(pt[1])) {
      return refuse('invalid')
    }
    points.push([pt[0], pt[1]])
  }
  const cloned: DecorStroke = {
    id: stroke.id,
    color: stroke.color,
    width: stroke.width,
    points,
  }
  return ok({
    ...s,
    decor: { ...s.decor, strokes: [...s.decor.strokes, cloned] },
  })
}

export function removeDecorStroke(s: Score, strokeId: string): ScoreResult {
  if (!s.decor.strokes.some((x) => x.id === strokeId)) return refuse('not-found')
  return ok({
    ...s,
    decor: { ...s.decor, strokes: s.decor.strokes.filter((x) => x.id !== strokeId) },
  })
}

export const clearDecorStrokes = (s: Score): Score => ({
  ...s,
  decor: { ...s.decor, strokes: [] },
})

export function addDecorSticker(s: Score, sticker: DecorSticker): ScoreResult {
  if (s.decor.stickers.length >= MAX_DECOR_STICKERS) return refuse('limit')
  if (
    !isDecorId(sticker.id) ||
    s.decor.stickers.some((x) => x.id === sticker.id) ||
    !isDecorStickerKind(sticker.kind) ||
    !isDecorCoord(sticker.x) ||
    !isDecorCoord(sticker.y) ||
    !Number.isFinite(sticker.scale) ||
    sticker.scale < MIN_DECOR_STICKER_SCALE ||
    sticker.scale > MAX_DECOR_STICKER_SCALE ||
    !Number.isFinite(sticker.rot) ||
    sticker.rot < MIN_DECOR_STICKER_ROT ||
    sticker.rot > MAX_DECOR_STICKER_ROT
  ) {
    return refuse('invalid')
  }
  return ok({
    ...s,
    decor: { ...s.decor, stickers: [...s.decor.stickers, { ...sticker }] },
  })
}

export type DecorStickerPatch = Partial<Pick<DecorSticker, 'kind' | 'x' | 'y' | 'scale' | 'rot'>>

export function updateDecorSticker(
  s: Score,
  stickerId: string,
  patch: DecorStickerPatch,
): ScoreResult {
  const existing = s.decor.stickers.find((x) => x.id === stickerId)
  if (!existing) return refuse('not-found')
  if (patch.kind !== undefined && !isDecorStickerKind(patch.kind)) return refuse('invalid')
  if (patch.x !== undefined && !isDecorCoord(patch.x)) return refuse('invalid')
  if (patch.y !== undefined && !isDecorCoord(patch.y)) return refuse('invalid')
  if (patch.scale !== undefined && !Number.isFinite(patch.scale)) return refuse('invalid')
  if (patch.rot !== undefined && !Number.isFinite(patch.rot)) return refuse('invalid')
  const next: DecorSticker = {
    ...existing,
    ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
    ...(patch.x !== undefined ? { x: patch.x } : {}),
    ...(patch.y !== undefined ? { y: patch.y } : {}),
    ...(patch.scale !== undefined
      ? { scale: Math.max(MIN_DECOR_STICKER_SCALE, Math.min(MAX_DECOR_STICKER_SCALE, patch.scale)) }
      : {}),
    ...(patch.rot !== undefined
      ? { rot: Math.max(MIN_DECOR_STICKER_ROT, Math.min(MAX_DECOR_STICKER_ROT, patch.rot)) }
      : {}),
  }
  return ok({
    ...s,
    decor: {
      ...s.decor,
      stickers: s.decor.stickers.map((x) => (x.id === stickerId ? next : x)),
    },
  })
}

export function removeDecorSticker(s: Score, stickerId: string): ScoreResult {
  if (!s.decor.stickers.some((x) => x.id === stickerId)) return refuse('not-found')
  return ok({
    ...s,
    decor: { ...s.decor, stickers: s.decor.stickers.filter((x) => x.id !== stickerId) },
  })
}

export type LyricLineResult =
  | {
      ok: true
      score: Score /** Syllables written. */
      assigned: number /** Words that found no note. */
      leftover: number
    }
  | { ok: false; reason: ScoreRefusal }

/**
 * Type a line of lyrics for one verse from a note on: words split on spaces and hyphens, one per
 * syllable slot (rests and tie continuations are skipped). Words beyond the last slot are dropped
 * and counted in `leftover`; slots after the line are left alone.
 */
export function setLyricLine(
  s: Score,
  verse: number,
  from: NoteRef,
  text: string,
): LyricLineResult {
  if (!Number.isInteger(verse) || verse < 0 || verse >= s.verses)
    return { ok: false, reason: 'invalid' }
  const words = text.split(/[\s-]+/).filter((w) => w !== '')
  if (words.some((w) => w.length > MAX_SYLLABLE_LENGTH)) return { ok: false, reason: 'invalid' }
  const key = (r: NoteRef) => r.bar * 1000 + r.index
  const slots = lyricSlots(s).filter((r) => key(r) >= key(from))
  let cur = s
  let k = 0
  for (const slot of slots) {
    if (k >= words.length) break
    const r = setLyric(cur, slot.bar, slot.index, verse, words[k] as string)
    if (!r.ok) return { ok: false, reason: r.reason }
    cur = r.score
    k++
  }
  return { ok: true, score: cur, assigned: k, leftover: words.length - k }
}

// ---- instrument draft <-> score bridge operations (M4 + M5) ----

export type BridgeResult =
  | { ok: true; score: Score }
  | { ok: false; reason: 'range'; outOfRangeCount: number }
  | { ok: false; reason: Exclude<ScoreRefusal, 'range'> }

function cloneNoteItem(n: ScoreNote): ScoreNote {
  const out: ScoreNote = { p: n.p, d: n.d }
  if (n.acc !== undefined) out.acc = n.acc
  if (n.tie) out.tie = true
  if (n.lyric) out.lyric = [...n.lyric]
  return out
}

function cloneHitItem(h: RhythmHit): RhythmHit {
  return { ...h }
}

function allocateFreshId(prefix: 'm' | 'r', used: Set<string>, startNum: number): string {
  let n = startNum
  while (used.has(`${prefix}${n}`)) n++
  const id = `${prefix}${n}`
  used.add(id)
  return id
}

function respellBarsStrict(
  bars: readonly ScoreNote[][],
  fromKey: KeySig,
  toKey: KeySig,
  transposeDelta: number,
): { bars: ScoreNote[][]; outOfRangeCount: number } {
  let outOfRangeCount = 0
  const out: ScoreNote[][] = []
  for (const bar of bars) {
    const nextBar: ScoreNote[] = []
    for (const n of bar) {
      const r = respellNote(n, fromKey, toKey, transposeDelta)
      if (r === null) {
        outOfRangeCount++
      } else {
        nextBar.push(r)
      }
    }
    out.push(nextBar)
  }
  return { bars: out, outOfRangeCount }
}

function padNoteBars(bars: readonly ScoreNote[][], targetLen: number): ScoreNote[][] {
  const out = bars.map((b) => b.map(cloneNoteItem))
  while (out.length < targetLen) out.push([])
  return out
}

function padHitBars(bars: readonly RhythmHit[][], targetLen: number): RhythmHit[][] {
  const out = bars.map((b) => b.map(cloneHitItem))
  while (out.length < targetLen) out.push([])
  return out
}

/**
 * Append a playground draft onto the end of `target` as a new phrase (M4 + M5):
 * - Refuses `'not-allowed'` on `timeSig` mismatch, draft `pickupTicks !== 0`, or completely empty draft.
 * - Respells all pitched notes from `draft.key` into `target.key` with `draft.transpose - target.transpose`;
 *   if ANY note respells outside `48..84`, refuses the whole transfer `{ ok: false, reason: 'range', outOfRangeCount }`.
 * - Transfers only non-empty draft extra melodies and rhythm rows with fresh unique IDs and `volumes.rows` entries.
 * - Pads all melodic tracks and rhythm rows to equal bar count, preserving target's `bpm`, `tempoWord`, `verses`, `bookPages`, and `decor`.
 */
export function appendDraftAsPhrase(target: Score, draft: Score): BridgeResult {
  if (draft.timeSig !== target.timeSig || draft.pickupTicks !== 0) {
    return { ok: false, reason: 'not-allowed' }
  }
  if (lastUsedBar(draft) < 0) return { ok: false, reason: 'not-allowed' }

  const addCount = barCount(draft)
  if (normalBars(target) + addCount > MAX_SCORE_BARS) {
    return { ok: false, reason: 'limit' }
  }

  const nonEmptyDraftExtra = draft.extraMelodies.filter((t) => t.bars.some((b) => b.length > 0))
  const nonEmptyDraftRhythm = draft.rhythm.filter((r) => r.bars.some((b) => b.length > 0))
  if (target.extraMelodies.length + nonEmptyDraftExtra.length > MAX_EXTRA_MELODIES) {
    return { ok: false, reason: 'limit' }
  }
  if (target.rhythm.length + nonEmptyDraftRhythm.length > MAX_RHYTHM_ROWS) {
    return { ok: false, reason: 'limit' }
  }

  const transposeDelta = draft.transpose - target.transpose
  const primaryRespelled = respellBarsStrict(
    draft.melody.bars,
    draft.key,
    target.key,
    transposeDelta,
  )
  let outOfRangeCount = primaryRespelled.outOfRangeCount
  const extraRespelled = nonEmptyDraftExtra.map((t) => {
    const r = respellBarsStrict(t.bars, draft.key, target.key, transposeDelta)
    outOfRangeCount += r.outOfRangeCount
    return { instrument: t.instrument, bars: r.bars }
  })
  if (outOfRangeCount > 0) {
    return { ok: false, reason: 'range', outOfRangeCount }
  }

  const targetBarTotal = barCount(target)
  const newTotal = targetBarTotal + addCount
  const usedIds = new Set<string>([
    ...target.extraMelodies.map((m) => m.id),
    ...target.rhythm.map((r) => r.id),
  ])
  const nextRowVols: Record<string, number> = { ...target.volumes.rows }

  const melodyBars = [
    ...target.melody.bars.map((b) => b.map(cloneNoteItem)),
    ...primaryRespelled.bars,
  ]

  const extraMelodies: MelodyTrack[] = [
    ...target.extraMelodies.map((m) => ({
      ...m,
      bars: padNoteBars(m.bars, newTotal),
    })),
    ...extraRespelled.map((t) => {
      const id = allocateFreshId('m', usedIds, 2)
      nextRowVols[id] = DEFAULT_VOLUME
      return {
        id,
        instrument: t.instrument,
        bars: [...Array.from({ length: targetBarTotal }, () => [] as ScoreNote[]), ...t.bars],
      }
    }),
  ]

  const rhythm: RhythmRow[] = [
    ...target.rhythm.map((r) => ({
      ...r,
      bars: padHitBars(r.bars, newTotal),
    })),
    ...nonEmptyDraftRhythm.map((r) => {
      const id = allocateFreshId('r', usedIds, 1)
      nextRowVols[id] = DEFAULT_VOLUME
      return {
        id,
        instrument: r.instrument,
        bars: [
          ...Array.from({ length: targetBarTotal }, () => [] as RhythmHit[]),
          ...r.bars.map((b) => b.map(cloneHitItem)),
        ],
      }
    }),
  ]

  return {
    ok: true,
    score: normalize({
      ...target,
      melody: { ...target.melody, bars: melodyBars },
      extraMelodies,
      rhythm,
      volumes: { ...target.volumes, rows: nextRowVols },
    }),
  }
}

/**
 * Merge a playground draft's `surface` into `target` as a parallel part (M4 + M5):
 * - Refuses `'not-allowed'` on `timeSig` or `pickupTicks` mismatch, or if `draft` has no non-empty content for `surface`.
 * - Assigns fresh unique IDs disjoint across both `target.extraMelodies` and `target.rhythm`, plus `volumes.rows[id] = DEFAULT_VOLUME`.
 * - Respells melodic notes with strict whole-transfer `'range'` refusal + `outOfRangeCount`.
 * - Pads shorter bar arrays on either side across all tracks/rows; preserves target `bpm`/`tempoWord`/`verses`/`bookPages`/`decor`.
 */
export function mergeDraftAsParallelPart(
  target: Score,
  draft: Score,
  surface: DraftSurface,
): BridgeResult {
  if (draft.timeSig !== target.timeSig || draft.pickupTicks !== target.pickupTicks) {
    return { ok: false, reason: 'not-allowed' }
  }

  const newTotal = Math.max(barCount(target), barCount(draft))
  const newNormal = newTotal - (hasPickup(target) ? 1 : 0)
  if (newNormal > MAX_SCORE_BARS) {
    return { ok: false, reason: 'limit' }
  }

  const usedIds = new Set<string>([
    ...target.extraMelodies.map((m) => m.id),
    ...target.rhythm.map((r) => r.id),
  ])
  const nextRowVols: Record<string, number> = { ...target.volumes.rows }

  if (surface === 'percussion') {
    const nonEmptyRows = draft.rhythm.filter((r) => r.bars.some((b) => b.length > 0))
    if (nonEmptyRows.length === 0) return { ok: false, reason: 'not-allowed' }
    if (target.rhythm.length + nonEmptyRows.length > MAX_RHYTHM_ROWS) {
      return { ok: false, reason: 'limit' }
    }
    const addedRows: RhythmRow[] = nonEmptyRows.map((r) => {
      const id = allocateFreshId('r', usedIds, 1)
      nextRowVols[id] = DEFAULT_VOLUME
      return { id, instrument: r.instrument, bars: padHitBars(r.bars, newTotal) }
    })
    return {
      ok: true,
      score: normalize({
        ...target,
        melody: { ...target.melody, bars: padNoteBars(target.melody.bars, newTotal) },
        extraMelodies: target.extraMelodies.map((m) => ({
          ...m,
          bars: padNoteBars(m.bars, newTotal),
        })),
        rhythm: [
          ...target.rhythm.map((r) => ({ ...r, bars: padHitBars(r.bars, newTotal) })),
          ...addedRows,
        ],
        volumes: { ...target.volumes, rows: nextRowVols },
      }),
    }
  }

  if (!isMelodyInstrument(surface)) return { ok: false, reason: 'invalid' }

  // Find non-empty melodic bars for `surface`: prefer matching instrument track, else draft primary melody.
  const matchingExtra = draft.extraMelodies.find(
    (m) => m.instrument === surface && m.bars.some((b) => b.length > 0),
  )
  const sourceBars =
    draft.melody.instrument === surface && draft.melody.bars.some((b) => b.length > 0)
      ? draft.melody.bars
      : matchingExtra
        ? matchingExtra.bars
        : draft.melody.bars.some((b) => b.length > 0)
          ? draft.melody.bars
          : null

  if (!sourceBars) return { ok: false, reason: 'not-allowed' }
  if (target.extraMelodies.length >= MAX_EXTRA_MELODIES) {
    return { ok: false, reason: 'limit' }
  }

  const transposeDelta = draft.transpose - target.transpose
  const respelled = respellBarsStrict(sourceBars, draft.key, target.key, transposeDelta)
  if (respelled.outOfRangeCount > 0) {
    return { ok: false, reason: 'range', outOfRangeCount: respelled.outOfRangeCount }
  }

  const id = allocateFreshId('m', usedIds, 2)
  nextRowVols[id] = DEFAULT_VOLUME
  const addedTrack: MelodyTrack = {
    id,
    instrument: surface,
    bars: padNoteBars(respelled.bars, newTotal),
  }

  return {
    ok: true,
    score: normalize({
      ...target,
      melody: { ...target.melody, bars: padNoteBars(target.melody.bars, newTotal) },
      extraMelodies: [
        ...target.extraMelodies.map((m) => ({ ...m, bars: padNoteBars(m.bars, newTotal) })),
        addedTrack,
      ],
      rhythm: target.rhythm.map((r) => ({ ...r, bars: padHitBars(r.bars, newTotal) })),
      volumes: { ...target.volumes, rows: nextRowVols },
    }),
  }
}

/**
 * Prepare a deep-cloned copy of `source` for the instrument playground draft (M5):
 * - Strips `bookPages: []` and resets `decor: defaultScoreDecor()` so draft storage never doubles quota.
 * - Enforces `pickupTicks: 0` (dropping pickup bar 0 if present while keeping at least 1 bar).
 */
export function prepareScoreForInstrumentDraft(source: Score): Score {
  const dropPickup = source.pickupTicks > 0
  const sliceNoteBars = (bars: readonly ScoreNote[][]): ScoreNote[][] => {
    const sliced = (dropPickup ? bars.slice(1) : bars).map((b) => b.map(cloneNoteItem))
    return sliced.length > 0 ? sliced : [[]]
  }
  const sliceHitBars = (bars: readonly RhythmHit[][]): RhythmHit[][] => {
    const sliced = (dropPickup ? bars.slice(1) : bars).map((b) => b.map(cloneHitItem))
    return sliced.length > 0 ? sliced : [[]]
  }

  const cloned: Score = {
    ...source,
    pickupTicks: 0,
    melody: {
      instrument: source.melody.instrument,
      bars: sliceNoteBars(source.melody.bars),
    },
    extraMelodies: source.extraMelodies.map((m) => ({
      id: m.id,
      instrument: m.instrument,
      bars: sliceNoteBars(m.bars),
    })),
    rhythm: source.rhythm.map((r) => ({
      id: r.id,
      instrument: r.instrument,
      bars: sliceHitBars(r.bars),
    })),
    volumes: {
      melody: source.volumes.melody,
      rows: { ...source.volumes.rows },
    },
    decor: defaultScoreDecor(),
    bookPages: [],
  }
  delete cloned.musicPages
  delete cloned.activeMusicPageId
  delete cloned.lineBars
  delete cloned.lineInstruments
  delete cloned.hideMelodyBadge
  return normalize(cloned)
}
