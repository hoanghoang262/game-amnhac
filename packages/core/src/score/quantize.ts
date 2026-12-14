import {
  type AccidentalKind,
  barCapacity,
  isAccidentalKind,
  isWrittenPitch,
  type KeySig,
  MAX_SCORE_BARS,
  MAX_WRITTEN_PITCH,
  MIN_WRITTEN_PITCH,
  type RhythmHit,
  type Score,
  type ScoreNote,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import { addBar, normalize, type ScoreRefusal } from './edit'
import { BEAT_TICKS, barCount, capacityOf, melodyTrackBars, spellMidi, ticksUsed } from './model'

const DESC_DURATIONS: readonly number[] = [16, 12, 8, 6, 4, 3, 2, 1]
const REST_DURATIONS: readonly number[] = [16, 8, 4, 2, 1]

/** Greedily decompose a positive tick count into valid `SCORE_DURATIONS` (largest first). */
export function decomposeTicks(ticks: number): number[] {
  if (!Number.isInteger(ticks) || ticks <= 0) return []
  const out: number[] = []
  let rem = ticks
  while (rem > 0) {
    const d = DESC_DURATIONS.find((x) => x <= rem) as number
    out.push(d)
    rem -= d
  }
  return out
}

/** Beat-aligned rest decomposition inside a single bar for `[from, to)`. */
function restRuns(from: number, to: number): number[] {
  const out: number[] = []
  let t = from
  while (t < to) {
    const d = REST_DURATIONS.find((x) => t % x === 0 && t + x <= to) as number
    out.push(d)
    t += d
  }
  return out
}

function explicitAccOffset(acc: AccidentalKind | undefined): -1 | 0 | 1 {
  return acc === 'sharp' ? 1 : acc === 'flat' ? -1 : 0
}

export type StepInsertResult =
  | { ok: true; score: Score; nextBar: number }
  | { ok: false; reason: ScoreRefusal }

/**
 * Step-insert a note (or rest) onto `trackId`:
 * - Automatically splits across barlines and ties pitched segments (rests are never tied).
 * - Auto-adds bars (padding every track/row equally) up to `MAX_SCORE_BARS` (32), refusing `'limit'`
 *   without partial mutation if the note cannot fit within 32 normal bars.
 * - Refuses `'range'` for written pitches outside `48..84` or explicit `C6+♯` / `C3+♭`.
 */
export function stepInsertNote(
  score: Score,
  trackId: 'melody' | string,
  note: { p: number | null; d: number; acc?: AccidentalKind },
  startBar?: number,
): StepInsertResult {
  const trackBars = melodyTrackBars(score, trackId)
  if (!trackBars) return { ok: false, reason: 'not-found' }
  if (!Number.isInteger(note.d) || note.d <= 0) return { ok: false, reason: 'invalid' }

  if (note.p !== null) {
    if (!isWrittenPitch(note.p)) {
      const reason =
        Number.isInteger(note.p) && (note.p < MIN_WRITTEN_PITCH || note.p > MAX_WRITTEN_PITCH)
          ? 'range'
          : 'invalid'
      return { ok: false, reason }
    }
    if (note.acc !== undefined) {
      if (!isAccidentalKind(note.acc)) return { ok: false, reason: 'invalid' }
      const sounded = note.p + explicitAccOffset(note.acc)
      if (sounded < MIN_WRITTEN_PITCH || sounded > MAX_WRITTEN_PITCH) {
        return { ok: false, reason: 'range' }
      }
    }
  } else if (note.acc !== undefined) {
    return { ok: false, reason: 'invalid' }
  }

  let curBar: number
  if (startBar !== undefined) {
    if (!Number.isInteger(startBar) || startBar < 0 || startBar >= barCount(score)) {
      return { ok: false, reason: 'not-found' }
    }
    curBar = startBar
  } else {
    let lastNonEmpty = -1
    for (let i = trackBars.length - 1; i >= 0; i--) {
      if ((trackBars[i]?.length ?? 0) > 0) {
        lastNonEmpty = i
        break
      }
    }
    curBar = Math.max(0, lastNonEmpty)
  }

  // Advance past any already-full bar before placing the first segment.
  let cur = score
  while (curBar < barCount(cur)) {
    const barsNow = melodyTrackBars(cur, trackId) as ScoreNote[][]
    const used = ticksUsed(barsNow[curBar] ?? [])
    if (used < capacityOf(cur, curBar)) break
    curBar++
  }

  // Plan all chunks across bars first (growing bars as needed).
  const placements: { bar: number; d: number }[] = []
  let rem = note.d
  let b = curBar
  while (rem > 0) {
    while (b >= barCount(cur)) {
      const added = addBar(cur)
      if (!added.ok) return { ok: false, reason: added.reason }
      cur = added.score
    }
    const barsNow = melodyTrackBars(cur, trackId) as ScoreNote[][]
    const used = ticksUsed(barsNow[b] ?? [])
    const cap = capacityOf(cur, b)
    const free = cap - used
    if (free <= 0) {
      b++
      continue
    }
    const take = Math.min(rem, free)
    const parts = note.p === null ? restRuns(used, used + take) : decomposeTicks(take)
    for (const d of parts) placements.push({ bar: b, d })
    rem -= take
    if (rem > 0) b++
  }

  // Apply planned segments onto `trackId`, tying pitched segments except the last.
  const sourceBars = melodyTrackBars(cur, trackId) as ScoreNote[][]
  const nextTrackBars = sourceBars.map((bar) => bar.map((x) => ({ ...x })))
  placements.forEach((seg, idx) => {
    const isLast = idx === placements.length - 1
    const built: ScoreNote = { p: note.p, d: seg.d }
    if (note.p !== null && note.acc !== undefined) built.acc = note.acc
    if (note.p !== null && !isLast) built.tie = true
    ;(nextTrackBars[seg.bar] as ScoreNote[]).push(built)
  })

  const updated: Score =
    trackId === 'melody'
      ? { ...cur, melody: { ...cur.melody, bars: nextTrackBars } }
      : {
          ...cur,
          extraMelodies: cur.extraMelodies.map((m) =>
            m.id === trackId ? { ...m, bars: nextTrackBars } : m,
          ),
        }

  const finalBar = (placements[placements.length - 1] as { bar: number }).bar
  const finalUsed = ticksUsed(nextTrackBars[finalBar] ?? [])
  const nextBar =
    finalUsed >= capacityOf(updated, finalBar) && finalBar + 1 < barCount(updated)
      ? finalBar + 1
      : finalBar

  return { ok: true, score: normalize(updated), nextBar }
}

/**
 * Step-insert a percussion hit (or rest) onto `rowId`:
 * - Splits across barlines cleanly (continuation of a struck hit across a barline becomes a rest so
 *   the drum is not re-struck), never ties, and auto-adds bars up to `MAX_SCORE_BARS` (32).
 */
export function stepInsertPercHit(
  score: Score,
  rowId: string,
  hit: { d: number; rest?: true; syllable?: string },
  startBar?: number,
): StepInsertResult {
  const row = score.rhythm.find((r) => r.id === rowId)
  if (!row) return { ok: false, reason: 'not-found' }
  if (!Number.isInteger(hit.d) || hit.d <= 0) return { ok: false, reason: 'invalid' }

  let curBar: number
  if (startBar !== undefined) {
    if (!Number.isInteger(startBar) || startBar < 0 || startBar >= barCount(score)) {
      return { ok: false, reason: 'not-found' }
    }
    curBar = startBar
  } else {
    let lastNonEmpty = -1
    for (let i = row.bars.length - 1; i >= 0; i--) {
      if ((row.bars[i]?.length ?? 0) > 0) {
        lastNonEmpty = i
        break
      }
    }
    curBar = Math.max(0, lastNonEmpty)
  }

  let cur = score
  while (curBar < barCount(cur)) {
    const rNow = cur.rhythm.find((r) => r.id === rowId)
    const used = ticksUsed(rNow?.bars[curBar] ?? [])
    if (used < capacityOf(cur, curBar)) break
    curBar++
  }

  const placements: { bar: number; d: number; isFirst: boolean }[] = []
  let rem = hit.d
  let b = curBar
  let first = true
  while (rem > 0) {
    while (b >= barCount(cur)) {
      const added = addBar(cur)
      if (!added.ok) return { ok: false, reason: added.reason }
      cur = added.score
    }
    const rNow = cur.rhythm.find((r) => r.id === rowId)
    const used = ticksUsed(rNow?.bars[b] ?? [])
    const cap = capacityOf(cur, b)
    const free = cap - used
    if (free <= 0) {
      b++
      continue
    }
    const take = Math.min(rem, free)
    const parts = hit.rest ? restRuns(used, used + take) : decomposeTicks(take)
    for (const d of parts) {
      placements.push({ bar: b, d, isFirst: first })
      first = false
    }
    rem -= take
    if (rem > 0) b++
  }

  const curRow = cur.rhythm.find((r) => r.id === rowId)
  if (!curRow) return { ok: false, reason: 'not-found' }
  const nextBars = curRow.bars.map((bar) => bar.map((x) => ({ ...x })))
  for (const seg of placements) {
    const item: RhythmHit = { d: seg.d }
    if (hit.rest === true || !seg.isFirst) item.rest = true
    if (seg.isFirst && hit.syllable !== undefined) item.syllable = hit.syllable
    ;(nextBars[seg.bar] as RhythmHit[]).push(item)
  }

  const updated: Score = {
    ...cur,
    rhythm: cur.rhythm.map((r) => (r.id === rowId ? { ...r, bars: nextBars } : r)),
  }
  const finalBar = (placements[placements.length - 1] as { bar: number }).bar
  const finalUsed = ticksUsed(nextBars[finalBar] ?? [])
  const nextBar =
    finalUsed >= capacityOf(updated, finalBar) && finalBar + 1 < barCount(updated)
      ? finalBar + 1
      : finalBar

  return { ok: true, score: normalize(updated), nextBar }
}

export interface LiveNoteEvent {
  midi: number
  onMs: number
  offMs: number
}

export interface QuantizeLiveOptions {
  bpm: number
  timeSig: ScoreTimeSig
  key: KeySig
  /** Minimum quantization grid in sixteenths (default 2 = eighth note). */
  gridTicks?: number
  /** Maximum bars to emit (default `MAX_SCORE_BARS` = 32). */
  maxBars?: number
  /** Origin timestamp in ms subtracted from `onMs`/`offMs` (default 0). */
  originMs?: number
}

/**
 * Pure Ring-0 live melody quantizer:
 * - Ignores MIDI outside `48..84`.
 * - Resolves polyphony monophonically (highest pitch wins simultaneous onset, truncates prior note).
 * - Enforces minimum `gridTicks` duration (default 2), decomposes durations into `SCORE_DURATIONS`,
 *   splits & ties across barlines (rests are never tied), spells pitches via `spellMidi(midi, key)`,
 *   and caps output at `maxBars <= 32`.
 */
export function quantizeLiveNotes(
  events: readonly LiveNoteEvent[],
  opts: QuantizeLiveOptions,
): ScoreNote[][] {
  if (!Number.isFinite(opts.bpm) || opts.bpm <= 0) return [[]]
  const grid = Math.max(1, Math.round(opts.gridTicks ?? 2))
  const maxBars = Math.max(1, Math.min(MAX_SCORE_BARS, Math.round(opts.maxBars ?? MAX_SCORE_BARS)))
  const cap = barCapacity(opts.timeSig)
  const maxTicks = maxBars * cap
  const tickMs = (60 / opts.bpm / BEAT_TICKS) * 1000
  const origin = opts.originMs ?? 0

  interface QNote {
    midi: number
    start: number
    end: number
  }
  const raw: QNote[] = []
  for (const ev of events) {
    if (
      !Number.isInteger(ev.midi) ||
      ev.midi < MIN_WRITTEN_PITCH ||
      ev.midi > MAX_WRITTEN_PITCH ||
      !Number.isFinite(ev.onMs) ||
      !Number.isFinite(ev.offMs)
    ) {
      continue
    }
    const start = Math.max(0, Math.round((ev.onMs - origin) / tickMs / grid) * grid)
    if (start >= maxTicks) continue
    const rawDur = Math.max(
      grid,
      Math.round(Math.max(0, ev.offMs - ev.onMs) / tickMs / grid) * grid,
    )
    const end = Math.min(maxTicks, start + rawDur)
    if (end <= start) continue
    raw.push({ midi: ev.midi, start, end })
  }
  if (raw.length === 0) return [[]]

  // Highest pitch wins simultaneous onsets.
  raw.sort((a, b) => a.start - b.start || b.midi - a.midi)
  const mono: QNote[] = []
  for (const ev of raw) {
    const prev = mono[mono.length - 1]
    if (prev && prev.start === ev.start) continue
    if (prev && prev.end > ev.start) prev.end = ev.start
    mono.push({ ...ev })
  }
  const kept = mono.filter((n) => n.end > n.start)
  if (kept.length === 0) return [[]]

  const lastEnd = (kept[kept.length - 1] as QNote).end
  const numBars = Math.min(maxBars, Math.max(1, Math.ceil(lastEnd / cap)))
  const bars: ScoreNote[][] = Array.from({ length: numBars }, () => [])

  const pushRestSpan = (fromTick: number, toTick: number) => {
    let t = fromTick
    while (t < toTick) {
      const b = Math.floor(t / cap)
      const barEnd = Math.min(toTick, (b + 1) * cap)
      const localFrom = t - b * cap
      const localTo = barEnd - b * cap
      for (const d of restRuns(localFrom, localTo)) {
        ;(bars[b] as ScoreNote[]).push({ p: null, d })
      }
      t = barEnd
    }
  }

  const pushPitchedSpan = (
    fromTick: number,
    toTick: number,
    spelled: { p: number; acc?: AccidentalKind },
  ) => {
    const segs: { bar: number; d: number }[] = []
    let t = fromTick
    while (t < toTick) {
      const b = Math.floor(t / cap)
      const barEnd = Math.min(toTick, (b + 1) * cap)
      for (const d of decomposeTicks(barEnd - t)) {
        segs.push({ bar: b, d })
      }
      t = barEnd
    }
    segs.forEach((seg, idx) => {
      const note: ScoreNote = { p: spelled.p, d: seg.d }
      if (spelled.acc !== undefined) note.acc = spelled.acc
      if (idx < segs.length - 1) note.tie = true
      ;(bars[seg.bar] as ScoreNote[]).push(note)
    })
  }

  let cursor = 0
  for (const ev of kept) {
    if (ev.start > cursor) pushRestSpan(cursor, ev.start)
    const spelled = spellMidi(ev.midi, opts.key)
    if (spelled) pushPitchedSpan(ev.start, ev.end, spelled)
    cursor = ev.end
  }

  return bars
}

export interface LivePercEvent {
  onMs: number
}

export interface QuantizePercOptions {
  bpm: number
  timeSig: ScoreTimeSig
  /** Quantization grid in sixteenths (default 2 = eighth note). */
  gridTicks?: number
  /** Maximum bars to emit (default `MAX_SCORE_BARS` = 32). */
  maxBars?: number
  /** Origin timestamp in ms subtracted from `onMs` (default 0). */
  originMs?: number
}

/** Pure Ring-0 live percussion quantizer: snaps hits to grid, fills gaps with beat-aligned rests, caps at 32 bars. */
export function quantizeLivePercHits(
  events: readonly LivePercEvent[],
  opts: QuantizePercOptions,
): RhythmHit[][] {
  if (!Number.isFinite(opts.bpm) || opts.bpm <= 0) return [[]]
  const grid = Math.max(1, Math.round(opts.gridTicks ?? 2))
  const maxBars = Math.max(1, Math.min(MAX_SCORE_BARS, Math.round(opts.maxBars ?? MAX_SCORE_BARS)))
  const cap = barCapacity(opts.timeSig)
  const maxTicks = maxBars * cap
  const tickMs = (60 / opts.bpm / BEAT_TICKS) * 1000
  const origin = opts.originMs ?? 0

  const startSet = new Set<number>()
  for (const ev of events) {
    if (!Number.isFinite(ev.onMs)) continue
    const start = Math.max(0, Math.round((ev.onMs - origin) / tickMs / grid) * grid)
    if (start < maxTicks) startSet.add(start)
  }
  const starts = [...startSet].sort((a, b) => a - b)
  if (starts.length === 0) return [[]]

  const hits: { start: number; end: number }[] = starts.map((start, idx) => {
    const barEnd = (Math.floor(start / cap) + 1) * cap
    const nextStart = idx + 1 < starts.length ? (starts[idx + 1] as number) : maxTicks
    const dur = Math.min(grid, barEnd - start, nextStart - start)
    return { start, end: start + Math.max(1, dur) }
  })

  const lastEnd = (hits[hits.length - 1] as { end: number }).end
  const numBars = Math.min(maxBars, Math.max(1, Math.ceil(lastEnd / cap)))
  const bars: RhythmHit[][] = Array.from({ length: numBars }, () => [])

  const pushRestSpan = (fromTick: number, toTick: number) => {
    let t = fromTick
    while (t < toTick) {
      const b = Math.floor(t / cap)
      const barEnd = Math.min(toTick, (b + 1) * cap)
      const localFrom = t - b * cap
      const localTo = barEnd - b * cap
      for (const d of restRuns(localFrom, localTo)) {
        ;(bars[b] as RhythmHit[]).push({ d, rest: true })
      }
      t = barEnd
    }
  }

  let cursor = 0
  for (const h of hits) {
    if (h.start > cursor) pushRestSpan(cursor, h.start)
    const b = Math.floor(h.start / cap)
    const parts = decomposeTicks(h.end - h.start)
    parts.forEach((d, idx) => {
      ;(bars[b] as RhythmHit[]).push(idx === 0 ? { d } : { d, rest: true })
    })
    cursor = h.end
  }

  return bars
}
