import type { Piece } from './piece'
import { measureTicks, TICKS_PER_BEAT } from './timesig'

export interface TimelineEvent {
  /** Start, in seconds from the beginning, at the BPM it was built with. */
  time: number
  /** Duration in seconds. */
  duration: number
  /** Start / length in eighth-note ticks (tempo independent). */
  tick: number
  ticks: number
  midi: number | null
  noteId: string
  measure: number
}

export interface Beat {
  tick: number
  time: number
  strong: boolean
}

export interface Timeline {
  events: TimelineEvent[]
  beats: Beat[]
  totalTicks: number
  totalSeconds: number
  bpm: number
  /** Ticks of silent count-in at the start (clicks only). */
  countInTicks?: number
}

export const MIN_BPM = 60
export const MAX_BPM = 120
export const DEFAULT_BPM = 80

export function clampBpm(bpm: number): number {
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)))
}

/** Seconds per tick (an eighth note) at a given BPM (BPM counts quarter notes). */
export function tickSeconds(bpm: number): number {
  return 60 / bpm / TICKS_PER_BEAT
}

/** Index of the last measure with any content, or -1. */
function lastUsedMeasure(piece: Piece): number {
  let last = -1
  piece.measures.forEach((m, i) => {
    if (m.length > 0) last = i
  })
  return last
}

/**
 * Turn a piece into timed events. Each measure starts at a multiple of the measure capacity, so a
 * measure that is not full is followed by silence. Playback ends after the last non-empty measure.
 */
export function buildTimeline(piece: Piece, bpm: number): Timeline {
  const cap = measureTicks(piece.timeSig)
  const ts = tickSeconds(bpm)
  const events: TimelineEvent[] = []
  const lastMeasure = lastUsedMeasure(piece)
  piece.measures.forEach((measure, mi) => {
    let tick = mi * cap
    for (const note of measure) {
      events.push({
        time: tick * ts,
        duration: note.ticks * ts,
        tick,
        ticks: note.ticks,
        midi: note.midi,
        noteId: note.id,
        measure: mi,
      })
      tick += note.ticks
    }
  })
  const totalTicks = (lastMeasure + 1) * cap
  const beats: Beat[] = []
  for (let t = 0; t < totalTicks; t += TICKS_PER_BEAT) {
    beats.push({ tick: t, time: t * ts, strong: t % cap === 0 })
  }
  return { events, beats, totalTicks, totalSeconds: totalTicks * ts, bpm }
}

export interface RangeOptions {
  /** First and last measure to play (inclusive); default the whole piece. */
  from?: number
  to?: number
  /** Add one measure of clicks before the music. */
  countIn?: boolean
}

/** Timeline of a part of the piece (play from a measure, loop A-B), optionally with a one-measure count-in. */
export function rangeTimeline(piece: Piece, bpm: number, opts: RangeOptions = {}): Timeline {
  const full = buildTimeline(piece, bpm)
  const cap = measureTicks(piece.timeSig)
  const last = Math.max(0, Math.round(full.totalTicks / cap) - 1)
  // Starting after the last written measure has nothing to play (never fall back to another measure).
  if (opts.from !== undefined && opts.from > last) {
    return { events: [], beats: [], totalTicks: 0, totalSeconds: 0, bpm, countInTicks: 0 }
  }
  const from = Math.max(0, Math.min(opts.from ?? 0, last))
  const to = Math.max(from, Math.min(opts.to ?? last, last))
  const lead = opts.countIn ? cap : 0
  const ts = tickSeconds(bpm)
  const shift = lead - from * cap
  const events = full.events
    .filter((e) => e.measure >= from && e.measure <= to)
    .map((e) => ({ ...e, tick: e.tick + shift, time: (e.tick + shift) * ts }))
  const totalTicks = lead + (to - from + 1) * cap
  const beats: Beat[] = []
  for (let t = 0; t < totalTicks; t += TICKS_PER_BEAT) {
    beats.push({ tick: t, time: t * ts, strong: t % cap === 0 })
  }
  return { events, beats, totalTicks, totalSeconds: totalTicks * ts, bpm, countInTicks: lead }
}
