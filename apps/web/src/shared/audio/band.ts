import type { TimbreId } from './engine'
import type { PercId } from './percussion'

/**
 * Multi-track band player. Consumes the classroom timeline (`PlayEvent[]`) and schedules every track
 * on the audio clock with the same look-ahead design as `Scheduler`. Ticks are sixteenth notes
 * (a quarter = 4 ticks); the event's own `time`/`duration` are ignored, the player re-times from
 * `tick`/`ticks` so tempo can change live. UI callbacks are plain functions (no React state).
 */

/** Local structural twin of core's `PlayEvent` (kept in sync by the design doc, not by import). */
export interface PlayEvent {
  time: number
  duration: number
  tick: number
  ticks: number
  /** 'melody', an extra melody track id (e.g. 'm2', 'm3'), or a rhythm row id. */
  track: string
  /** Sounding pitch (key and transpose already applied); null = rest (or percussion). */
  midi: number | null
  /** Optional melodic timbre from the timeline (overridden by TrackSettings.instrument). */
  instrument?: TimbreId
  perc?: PercId
  bar: number
  index: number
  /** Optional: marks a silent step on a percussion row (no hit, still reported to the UI). */
  rest?: boolean
}

export interface TrackSettings {
  /** Melody timbre (ignored for percussion events). Default 'piano'. */
  instrument?: TimbreId
  /** 0..1, default 0.8. */
  volume?: number
  muted?: boolean
  solo?: boolean
}

/** A per-track output with a live gain. */
export interface BandBus {
  setGain(value: number): void
  /** Silence the bus now: cut its sounding and scheduled notes, then release it. */
  dispose(): void
}

/** Where sound goes. Implemented on the Web Audio engine; faked in tests. */
export interface BandSink {
  createBus(): BandBus
  melody(bus: BandBus, timbre: TimbreId, midi: number, when: number, duration: number): void
  perc(bus: BandBus, id: PercId, when: number, accent: boolean): void
  click(bus: BandBus, strong: boolean, when: number): void
  /** Seconds between the audio clock and what the listener hears (HDMI/Bluetooth); default 0. */
  latency?(): number
}

export interface BandClock {
  now(): number
}

export interface BandOptions {
  events: readonly PlayEvent[]
  bpm: number
  /** Total length in ticks; default: end of the last event. */
  totalTicks?: number
  /** Where to start (ticks); default 0 (or the loop start). */
  startTick?: number
  /** Loop the half-open range [from, to) of ticks; to defaults to the total. */
  loop?: { from: number; to?: number } | null
  /** Clicks before the first note (0 = none). Not repeated on loop. */
  countInBeats?: number
  /** Ticks per beat of the time signature (default 4: x/4; use 6 for compound 6/8 dotted beats). */
  beatTicks?: number
  /** Which percussion hits are strong; default: all hits at full level. */
  isAccent?: (e: PlayEvent) => boolean
  tracks?: Record<string, TrackSettings>
  /** A note/hit/rest starts sounding (per track, close to its audio time). */
  onEvent?: (e: PlayEvent) => void
  /** That event's time is over (also fired for lit events on stop, so highlights never stick). */
  onEventEnd?: (e: PlayEvent) => void
  /** First event of a bar starts (once per bar per pass). */
  onBar?: (bar: number, tick: number) => void
  /** A count-in click. */
  onCountIn?: (beat: number, beats: number) => void
  /** Once, when playback ends by itself or via stop(). */
  onEnd?: () => void
}

export const TICKS_PER_QUARTER = 4
export const MIN_BPM = 30
export const MAX_BPM = 240
/**
 * How far ahead notes go onto the audio clock. Generous on purpose: a weak school PC can stall
 * the main thread for a few hundred ms (layout, GC) and the music must not stumble.
 */
export const LOOKAHEAD_SECONDS = 0.35
export const TICK_INTERVAL_MS = 25
/** The first note sounds this long after Play, so the first schedule never lands in the past. */
export const START_DELAY = 0.2
/**
 * Music scheduled by `start` itself (the first notes, past the start delay). After that the
 * look-ahead ramps up to LOOKAHEAD_SECONDS over the first ~0.1 s of audio time: every note is a
 * handful of audio nodes, and scheduling half a second of a full band in one go is a long task
 * on a weak PC. The ramp keeps each timer step small while staying well ahead of the clock.
 */
export const FIRST_SCHEDULE_SECONDS = 0.05
const DEFAULT_VOLUME = 0.8
const CLICK_TRACK = '\u0000count-in'
const CLICK_VOLUME = 0.9

const clampBpm = (bpm: number) => Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)))
const tickSec = (bpm: number) => 60 / bpm / TICKS_PER_QUARTER

type UiItem = { at: number; run: () => void }

export class BandPlayer {
  private timer: ReturnType<typeof setInterval> | null = null
  private opts: BandOptions | null = null
  private events: PlayEvent[] = []
  private buses = new Map<string, BandBus>()
  private settings = new Map<string, TrackSettings>()
  private bpm = 90
  private loopRange: { from: number; to: number } | null = null
  private rangeEnd = 0
  private total = 0
  private beatTicks = TICKS_PER_QUARTER
  private cursorTick = 0
  private cursorTime = 0
  private eventIndex = 0
  private clickIndex = 0
  /** Tick of the first count-in click (the count-in sits right before the start tick). */
  private clickStart = 0
  private countIn = 0
  private lastBar = Number.NaN
  private ui: UiItem[] = []
  private active = new Set<PlayEvent>()
  private endAt = Number.POSITIVE_INFINITY
  private startedAt = 0

  constructor(
    private readonly sink: BandSink,
    private readonly clock: BandClock,
    private readonly setIntervalFn: (
      fn: () => void,
      ms: number,
    ) => ReturnType<typeof setInterval> = (fn, ms) => setInterval(fn, ms),
    private readonly clearIntervalFn: (id: ReturnType<typeof setInterval>) => void = (id) =>
      clearInterval(id),
  ) {}

  get playing(): boolean {
    return this.timer !== null
  }

  start(options: BandOptions): void {
    this.stop(false)
    const events = [...options.events].sort((a, b) => a.tick - b.tick)
    const last = events.reduce((m, e) => Math.max(m, e.tick + e.ticks), 0)
    const total = options.totalTicks ?? last
    const loop = options.loop
      ? { from: Math.max(0, options.loop.from), to: options.loop.to ?? total }
      : null
    const end = loop ? loop.to : total
    const startTick = Math.max(0, options.startTick ?? loop?.from ?? 0)
    if (end <= startTick || (loop && loop.to <= loop.from)) {
      options.onEnd?.()
      return
    }
    this.opts = options
    this.events = events
    this.bpm = clampBpm(options.bpm)
    this.loopRange = loop
    this.total = total
    this.rangeEnd = end
    this.beatTicks = Math.max(1, Math.floor(options.beatTicks ?? TICKS_PER_QUARTER))
    this.countIn = Math.max(0, Math.floor(options.countInBeats ?? 0))
    this.clickIndex = 0
    this.cursorTick = startTick - this.countIn * this.beatTicks
    this.clickStart = this.cursorTick
    this.startedAt = this.clock.now()
    this.cursorTime = this.startedAt + START_DELAY
    this.eventIndex = events.findIndex((e) => e.tick >= startTick)
    if (this.eventIndex < 0) this.eventIndex = events.length
    this.lastBar = Number.NaN
    this.ui = []
    this.active.clear()
    this.endAt = Number.POSITIVE_INFINITY
    for (const [id, s] of Object.entries(options.tracks ?? {}))
      this.settings.set(id, { ...this.settings.get(id), ...s })
    for (const id of new Set(events.map((e) => e.track))) this.bus(id)
    if (this.countIn > 0) this.bus(CLICK_TRACK)
    this.applyGains()
    this.timer = this.setIntervalFn(() => this.pump(), TICK_INTERVAL_MS)
    this.pump()
  }

  /**
   * Create the buses of these tracks ahead of time (when idle), so Play only schedules notes.
   * Silently does nothing when the sink cannot make buses yet (audio still locked).
   */
  prepare(tracks: readonly string[]): void {
    if (this.timer !== null) return
    try {
      for (const id of tracks) this.bus(id)
    } catch {
      /* not unlocked yet: start() creates them */
    }
  }

  /** Live tempo change: affects everything not yet scheduled (at most the look-ahead stays old). */
  setBpm(bpm: number): void {
    this.bpm = clampBpm(bpm)
  }

  /** Change a track live (volume, mute, solo, instrument). Works before and during playback. */
  setTrack(track: string, patch: TrackSettings): void {
    this.settings.set(track, { ...this.settings.get(track), ...patch })
    this.applyGains()
  }

  /** Turn looping on (range in ticks, `to` defaults to the total) or off (null) while playing. */
  setLoop(loop: { from: number; to?: number } | null): void {
    if (!loop) {
      this.loopRange = null
      this.rangeEnd = this.total
      this.endAt = Number.POSITIVE_INFINITY
      return
    }
    const from = Math.max(0, loop.from)
    const to = loop.to ?? this.total
    if (!(to > from)) return // an empty or inverted range would never advance: keep the old one
    this.loopRange = { from, to }
    this.rangeEnd = to
    this.endAt = Number.POSITIVE_INFINITY
  }

  stop(notify = true): void {
    if (this.timer === null) return
    this.clearIntervalFn(this.timer)
    this.timer = null
    const opts = this.opts
    this.opts = null
    this.ui = []
    for (const b of this.buses.values()) b.dispose()
    this.buses.clear()
    const lit = [...this.active]
    this.active.clear()
    for (const e of lit) opts?.onEventEnd?.(e)
    if (notify) opts?.onEnd?.()
  }

  /** One look-ahead step. Public so tests can drive it with a fake clock. */
  pump(): void {
    const opts = this.opts
    if (!opts) return
    const now = this.clock.now()
    // ramp: the start delay plus a little at first, then the full look-ahead
    const ahead = Math.min(
      LOOKAHEAD_SECONDS,
      START_DELAY + FIRST_SCHEDULE_SECONDS + (now - this.startedAt),
    )
    const horizon = now + ahead

    for (;;) {
      const ev = this.events[this.eventIndex]
      const evTick = ev && ev.tick < this.rangeEnd ? ev.tick : Number.POSITIVE_INFINITY
      const clickTick =
        this.clickIndex < this.countIn
          ? this.clickStart + this.clickIndex * this.beatTicks
          : Number.POSITIVE_INFINITY
      const nextTick = Math.min(evTick, clickTick)

      if (nextTick === Number.POSITIVE_INFINITY) {
        if (this.loopRange) {
          // A loop end behind the cursor (set live) wraps right away, never into the past.
          const when =
            this.rangeEnd <= this.cursorTick
              ? Math.max(this.cursorTime, now)
              : this.cursorTime + (this.rangeEnd - this.cursorTick) * tickSec(this.bpm)
          if (when > horizon) break
          this.cursorTime = when
          this.cursorTick = this.loopRange.from
          const from = this.loopRange.from
          this.eventIndex = this.events.findIndex((e) => e.tick >= from)
          if (this.eventIndex < 0) this.eventIndex = this.events.length
          this.lastBar = Number.NaN
          continue
        }
        if (this.endAt === Number.POSITIVE_INFINITY) {
          this.endAt =
            this.cursorTime + Math.max(0, this.rangeEnd - this.cursorTick) * tickSec(this.bpm)
        }
        break
      }

      const when = this.cursorTime + (nextTick - this.cursorTick) * tickSec(this.bpm)
      if (when > horizon) break
      this.cursorTime = when
      this.cursorTick = nextTick

      if (clickTick === nextTick) {
        const beat = this.clickIndex
        this.sink.click(this.bus(CLICK_TRACK), beat === 0, when)
        this.queue(when, () => opts.onCountIn?.(beat + 1, this.countIn))
        this.clickIndex += 1
      } else if (ev) {
        this.scheduleEvent(ev, when)
        this.eventIndex += 1
      }
    }

    if (this.ui.length > 0) {
      this.ui.sort((a, b) => a.at - b.at)
      while (this.ui.length > 0 && (this.ui[0] as UiItem).at <= now) {
        ;(this.ui.shift() as UiItem).run()
      }
    }
    if (now >= this.endAt && this.ui.length === 0) this.stop(true)
  }

  private bus(track: string): BandBus {
    let b = this.buses.get(track)
    if (!b) {
      b = this.sink.createBus()
      this.buses.set(track, b)
    }
    return b
  }

  private applyGains(): void {
    const soloing = [...this.settings.values()].some((s) => s.solo)
    for (const [id, bus] of this.buses) {
      if (id === CLICK_TRACK) {
        bus.setGain(CLICK_VOLUME)
        continue
      }
      const s = this.settings.get(id)
      const audible = !s?.muted && (!soloing || !!s?.solo)
      bus.setGain(audible ? Math.max(0, Math.min(1, s?.volume ?? DEFAULT_VOLUME)) : 0)
    }
  }

  private scheduleEvent(ev: PlayEvent, when: number): void {
    const opts = this.opts
    const ts = tickSec(this.bpm)
    const ticks = Math.min(ev.ticks, this.rangeEnd - ev.tick)
    const dur = ticks * ts
    const bus = this.bus(ev.track)
    if (ev.perc && !ev.rest) {
      this.sink.perc(bus, ev.perc, when, opts?.isAccent ? opts.isAccent(ev) : true)
    } else if (ev.midi !== null && !ev.rest) {
      const timbre = this.settings.get(ev.track)?.instrument ?? ev.instrument ?? 'piano'
      this.sink.melody(bus, timbre, ev.midi, when, dur)
    }
    if (ev.bar !== this.lastBar) {
      this.lastBar = ev.bar
      this.queue(when, () => opts?.onBar?.(ev.bar, ev.tick))
    }
    this.queue(when, () => {
      this.active.add(ev)
      opts?.onEvent?.(ev)
    })
    this.queue(when + dur, () => {
      this.active.delete(ev)
      opts?.onEventEnd?.(ev)
    })
  }

  /** Run `run` when the sound scheduled for audio time `at` reaches the listener's ears. */
  private queue(at: number, run: () => void): void {
    this.ui.push({ at: at + (this.sink.latency?.() ?? 0), run })
  }
}
