import type { MelodyInstrument, PercId, Score } from '@vonhac/contracts'
import { effectiveLineBars } from './edit'
import {
  allMelodyTracks,
  BEAT_TICKS,
  barCount,
  barStartTick,
  capacityOf,
  hasPickup,
  lastUsedBar,
  nextNoteRefInBars,
  noteSoundingMidi,
  startTicks,
} from './model'

/** One thing to sound or show, for every track, in one list sorted by time. */
export interface PlayEvent {
  /** Start in seconds from the beginning of the timeline (at the bpm it was built with). */
  time: number
  duration: number
  /** Start / length in sixteenths (tempo independent). */
  tick: number
  ticks: number
  track: 'melody' | string
  /** Sounding pitch (key signature + transpose applied); null for rests and percussion. */
  midi: number | null
  /** Melodic instrument timbre for melodic track events (`'melody'` and `extraMelodies`). */
  instrument?: MelodyInstrument
  perc?: PercId
  /** True for rests (melody or rhythm): nothing to sound, but the UI may still show them. */
  rest?: true
  /** Bar (score bar index; 0 is the pickup when there is one) and index of the item in the bar. */
  bar: number
  index: number
  /** Tie chain: the (bar, index) of the last note merged into this event. */
  endBar?: number
  endIndex?: number
  syllable?: string
}

export interface ScoreBeat {
  tick: number
  time: number
  strong: boolean
}

export interface BarTime {
  bar: number
  tick: number
  time: number
  ticks: number
}

export interface ScoreTimeline {
  events: PlayEvent[]
  beats: ScoreBeat[]
  bars: BarTime[]
  totalTicks: number
  totalSeconds: number
  bpm: number
  /** Ticks of silent count-in at the start (clicks only; events are already shifted). */
  countInTicks: number
}

/** Seconds per sixteenth at a bpm (bpm counts quarter notes). */
export function sixteenthSeconds(bpm: number): number {
  return 60 / bpm / BEAT_TICKS
}

/** Melody events across all melodic tracks (tie chains merged) and rhythm events for the whole score, plus beats and bar times. */
export function buildPlayTimeline(score: Score, bpm: number): ScoreTimeline {
  const sec = sixteenthSeconds(bpm)
  const events: PlayEvent[] = []
  const n = barCount(score)
  const consumed = new Set<string>()
  const lastBar = lastUsedBar(score)
  const melodyTracks = allMelodyTracks(score)

  // Map bar index -> per-line melodic instrument override when `score.lineInstruments` is set
  const barLineInst = new Map<number, MelodyInstrument>()
  if (score.lineInstruments && score.lineInstruments.length > 0) {
    const lines = effectiveLineBars(score)
    let cursor = hasPickup(score) ? 1 : 0
    lines.forEach((cnt, li) => {
      const inst = score.lineInstruments?.[li] ?? score.melody.instrument
      if (li === 0 && hasPickup(score)) barLineInst.set(0, inst)
      for (let k = 0; k < cnt; k++) {
        barLineInst.set(cursor + k, inst)
      }
      cursor += cnt
    })
  }

  for (let b = 0; b < n; b++) {
    const barStart = barStartTick(score, b)
    for (const mTrack of melodyTracks) {
      const trackInst =
        mTrack.id === 'melody' ? (barLineInst.get(b) ?? mTrack.instrument) : mTrack.instrument
      const bar = mTrack.bars[b] ?? []
      const starts = startTicks(bar)
      // An empty primary melody bar still gets a melody rest event, so a player can report every bar.
      if (mTrack.id === 'melody' && bar.length === 0 && b <= lastBar) {
        const ticks = capacityOf(score, b)
        events.push({
          time: barStart * sec,
          duration: ticks * sec,
          tick: barStart,
          ticks,
          track: 'melody',
          instrument: trackInst,
          midi: null,
          rest: true,
          bar: b,
          index: 0,
        })
      }
      bar.forEach((note, i) => {
        if (consumed.has(`${mTrack.id}:${b}:${i}`)) return
        let ticks = note.d
        let endBar = b
        let endIndex = i
        if (note.p !== null) {
          const baseSounding = noteSoundingMidi(note, score.key, 0)
          let cur = note
          let cb = b
          let ci = i
          while (cur.tie) {
            const nx = nextNoteRefInBars(score, mTrack.bars, cb, ci)
            const target = nx ? mTrack.bars[nx.bar]?.[nx.index] : undefined
            if (
              !nx ||
              !target ||
              baseSounding === null ||
              noteSoundingMidi(target, score.key, 0) !== baseSounding
            ) {
              break
            }
            consumed.add(`${mTrack.id}:${nx.bar}:${nx.index}`)
            ticks += target.d
            endBar = nx.bar
            endIndex = nx.index
            cur = target
            cb = nx.bar
            ci = nx.index
          }
        }
        const tick = barStart + (starts[i] as number)
        const ev: PlayEvent = {
          time: tick * sec,
          duration: ticks * sec,
          tick,
          ticks,
          track: mTrack.id,
          instrument: trackInst,
          midi: noteSoundingMidi(note, score.key, score.transpose),
          bar: b,
          index: i,
        }
        if (note.p === null) ev.rest = true
        if (endBar !== b || endIndex !== i) {
          ev.endBar = endBar
          ev.endIndex = endIndex
        }
        events.push(ev)
      })
    }
    for (const row of score.rhythm) {
      const hits = row.bars[b] ?? []
      const hs = startTicks(hits)
      hits.forEach((hit, i) => {
        const tick = barStart + (hs[i] as number)
        const ev: PlayEvent = {
          time: tick * sec,
          duration: hit.d * sec,
          tick,
          ticks: hit.d,
          track: row.id,
          midi: null,
          perc: row.instrument,
          bar: b,
          index: i,
        }
        if (hit.rest === true) ev.rest = true
        if (hit.syllable) ev.syllable = hit.syllable
        events.push(ev)
      })
    }
  }
  const trackOrder = new Map<string, number>()
  for (let i = 0; i < melodyTracks.length; i++) {
    trackOrder.set((melodyTracks[i] as (typeof melodyTracks)[number]).id, i)
  }
  for (let i = 0; i < score.rhythm.length; i++) {
    trackOrder.set((score.rhythm[i] as (typeof score.rhythm)[number]).id, melodyTracks.length + i)
  }
  const order = (t: string) => trackOrder.get(t) ?? melodyTracks.length + score.rhythm.length
  events.sort((a, b) => a.tick - b.tick || order(a.track) - order(b.track) || a.index - b.index)

  const bars: BarTime[] = []
  for (let b = 0; b < n; b++) {
    const tick = barStartTick(score, b)
    bars.push({ bar: b, tick, time: tick * sec, ticks: capacityOf(score, b) })
  }
  const last = lastUsedBar(score)
  const totalTicks = last < 0 ? 0 : (bars[last] as BarTime).tick + (bars[last] as BarTime).ticks
  const cap = capacityOf({ ...score, pickupTicks: 0 }, 1)
  // Beats sit on the grid of full bars: the downbeat of bar 1 is the first strong beat after a pickup.
  const grid = score.pickupTicks
  const beats: ScoreBeat[] = []
  for (let t = grid % BEAT_TICKS; t < totalTicks; t += BEAT_TICKS) {
    beats.push({ tick: t, time: t * sec, strong: (((t - grid) % cap) + cap) % cap === 0 })
  }
  return { events, beats, bars, totalTicks, totalSeconds: totalTicks * sec, bpm, countInTicks: 0 }
}

export interface PlayRange {
  /** First and last bar to play (inclusive); default all. */
  from?: number
  to?: number
  /** One bar of clicks first. */
  countIn?: boolean
}

/** Part of the score (for loop A-B / play from here), shifted to start at tick 0 (after the count-in). */
export function rangePlayTimeline(score: Score, bpm: number, opts: PlayRange = {}): ScoreTimeline {
  const full = buildPlayTimeline(score, bpm)
  const sec = sixteenthSeconds(bpm)
  const last = lastUsedBar(score)
  const empty: ScoreTimeline = {
    ...full,
    events: [],
    beats: [],
    bars: [],
    totalTicks: 0,
    totalSeconds: 0,
  }
  if (last < 0 || (opts.from !== undefined && opts.from > last)) return empty
  const from = Math.max(0, Math.min(opts.from ?? 0, last))
  const to = Math.max(from, Math.min(opts.to ?? last, last))
  const startTick = (full.bars[from] as BarTime).tick
  const endTick = (full.bars[to] as BarTime).tick + (full.bars[to] as BarTime).ticks
  const cap = capacityOf({ ...score, pickupTicks: 0 }, 1)
  const lead = opts.countIn ? cap : 0
  const shift = lead - startTick
  // Clip to [startTick, endTick): a note already sounding at the start restarts there with the
  // remaining length; a tie chain that runs past the end stops at the end.
  const events: PlayEvent[] = []
  for (const e of full.events) {
    const st = Math.max(e.tick, startTick)
    const en = Math.min(e.tick + e.ticks, endTick)
    if (st >= en) continue
    const tick = st + shift
    events.push({ ...e, tick, ticks: en - st, time: tick * sec, duration: (en - st) * sec })
  }
  const bars = full.bars
    .filter((b) => b.bar >= from && b.bar <= to)
    .map((b) => ({ ...b, tick: b.tick + shift, time: (b.tick + shift) * sec }))
  const beats: ScoreBeat[] = []
  for (let t = 0; t < lead; t += BEAT_TICKS) {
    beats.push({ tick: t, time: t * sec, strong: t === 0 })
  }
  for (const be of full.beats) {
    if (be.tick >= startTick && be.tick < endTick) {
      beats.push({ tick: be.tick + shift, time: (be.tick + shift) * sec, strong: be.strong })
    }
  }
  const totalTicks = lead + endTick - startTick
  return {
    events,
    beats,
    bars,
    totalTicks,
    totalSeconds: totalTicks * sec,
    bpm,
    countInTicks: lead,
  }
}
