import {
  clampBpm,
  TICKS_PER_BEAT,
  type Timeline,
  type TimelineEvent,
  tickSeconds,
} from '@vonhac/core'

/** Where scheduled sound goes. Implemented by the Web Audio engine; faked in tests. */
export interface Sink {
  /** Play a pitched note at audio-clock time `when` for `duration` seconds. */
  note(midi: number, when: number, duration: number): void
  /** Metronome click at audio-clock time `when`. */
  click(strong: boolean, when: number): void
}

export interface Clock {
  now(): number
}

export interface PlayOptions {
  timeline: Timeline
  bpm: number
  loop?: boolean
  metronome?: boolean
  /** Fired when a note/rest starts sounding (for highlighting). Runs close to the audio time. */
  onNoteOn?: (event: TimelineEvent) => void
  /** Fired when a note/rest ends. */
  onNoteOff?: (event: TimelineEvent) => void
  onBeat?: (strong: boolean, tick: number) => void
  /** Fired once when playback ends by itself or via stop(). */
  onEnd?: () => void
}

type UiItem = { at: number; run: () => void }

export const LOOKAHEAD_SECONDS = 0.15
export const TICK_INTERVAL_MS = 25
const START_DELAY = 0.06

/**
 * Look-ahead scheduler: a short interval timer schedules everything starting within the next
 * LOOKAHEAD_SECONDS straight onto the audio clock, so timing never depends on setTimeout accuracy.
 * UI callbacks are queued with their audio time and released when the clock reaches them.
 * Tempo can change while playing: it only affects notes not yet scheduled.
 */
export class Scheduler {
  private timer: ReturnType<typeof setInterval> | null = null
  private opts: PlayOptions | null = null
  private bpm = 80
  private loop = false
  private metronome = false
  /** Position (in ticks, within the current pass) up to which everything has been scheduled. */
  private cursorTick = 0
  /** Audio time corresponding to cursorTick. */
  private cursorTime = 0
  private eventIndex = 0
  private beatIndex = 0
  private ui: UiItem[] = []
  private endAt = Number.POSITIVE_INFINITY
  /** Events whose onNoteOn fired but not yet onNoteOff (closed out when playback stops). */
  private active = new Set<TimelineEvent>()

  constructor(
    private readonly sink: Sink,
    private readonly clock: Clock,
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

  start(options: PlayOptions): void {
    this.stop(false)
    if (options.timeline.totalTicks <= 0) {
      options.onEnd?.()
      return
    }
    this.opts = options
    this.bpm = clampBpm(options.bpm)
    this.loop = !!options.loop
    this.metronome = !!options.metronome
    this.cursorTick = 0
    this.cursorTime = this.clock.now() + START_DELAY
    this.eventIndex = 0
    this.beatIndex = 0
    this.ui = []
    this.active.clear()
    this.endAt = Number.POSITIVE_INFINITY
    this.timer = this.setIntervalFn(() => this.pump(), TICK_INTERVAL_MS)
    this.pump()
  }

  setBpm(bpm: number): void {
    this.bpm = clampBpm(bpm)
  }

  setLoop(loop: boolean): void {
    this.loop = loop
    // Turning loop on after the end was already worked out (last measure) must cancel that end.
    if (loop) this.endAt = Number.POSITIVE_INFINITY
  }

  setMetronome(on: boolean): void {
    this.metronome = on
  }

  stop(notify = true): void {
    if (this.timer === null) return
    this.clearIntervalFn(this.timer)
    this.timer = null
    const opts = this.opts
    this.opts = null
    this.ui = []
    // Close out notes that are still lit so the UI never keeps a stale highlight.
    const pending = [...this.active]
    this.active.clear()
    for (const ev of pending) opts?.onNoteOff?.(ev)
    if (notify) opts?.onEnd?.()
  }

  /** One look-ahead step. Public so tests can drive it with a fake clock. */
  pump(): void {
    const opts = this.opts
    if (!opts) return
    const now = this.clock.now()
    const horizon = now + LOOKAHEAD_SECONDS
    const tl = opts.timeline

    // A metronome switched on mid-play starts from the current position.
    const lead = tl.countInTicks ?? 0
    while (
      this.metronome &&
      (tl.beats[this.beatIndex]?.tick ?? Number.POSITIVE_INFINITY) < this.cursorTick
    ) {
      this.beatIndex += 1
    }

    // Schedule events and beats up to the horizon, tick by tick with the current tempo.
    for (;;) {
      const ev = tl.events[this.eventIndex]
      const nb = tl.beats[this.beatIndex]
      const beat = nb && (this.metronome || nb.tick < lead) ? nb : undefined
      const nextEventTick = ev ? ev.tick : Number.POSITIVE_INFINITY
      const nextBeatTick = beat ? beat.tick : Number.POSITIVE_INFINITY
      const nextTick = Math.min(nextEventTick, nextBeatTick)

      if (nextTick === Number.POSITIVE_INFINITY) {
        // Nothing left in this pass: move on (loop) or note the end.
        if (this.passDone(tl)) {
          if (this.loop) {
            // Carry over the trailing silence of the pass, then start the next one.
            this.cursorTime += (tl.totalTicks - this.cursorTick) * tickSeconds(this.bpm)
            // The count-in is only for the first pass: later passes start right after it.
            this.cursorTick = lead
            this.eventIndex = 0
            this.beatIndex = Math.min(tl.beats.length, lead / TICKS_PER_BEAT)
            this.endAt = Number.POSITIVE_INFINITY
            continue
          }
          break
        }
        break
      }

      const when = this.cursorTime + (nextTick - this.cursorTick) * tickSeconds(this.bpm)
      if (when > horizon) break
      this.cursorTime = when
      this.cursorTick = nextTick

      if (ev && nextEventTick === nextTick) {
        this.scheduleEvent(ev, when)
        this.eventIndex += 1
      }
      if (beat && nextBeatTick === nextTick) {
        this.sink.click(beat.strong, when)
        const strong = beat.strong
        this.ui.push({ at: when, run: () => opts.onBeat?.(strong, beat.tick) })
        this.beatIndex += 1
      }
    }

    // End of a non-looping pass: everything scheduled, wait for the last sound to finish.
    if (!this.loop && this.passDone(tl) && this.endAt === Number.POSITIVE_INFINITY) {
      this.endAt = this.cursorTime + (tl.totalTicks - this.cursorTick) * tickSeconds(this.bpm)
    }

    // Release due UI callbacks in time order.
    if (this.ui.length > 0) {
      this.ui.sort((a, b) => a.at - b.at)
      while (this.ui.length > 0 && (this.ui[0] as UiItem).at <= now) {
        ;(this.ui.shift() as UiItem).run()
      }
    }
    if (now >= this.endAt && this.ui.length === 0) this.stop(true)
  }

  private passDone(tl: Timeline): boolean {
    const lead = tl.countInTicks ?? 0
    const need = this.metronome ? tl.beats.length : Math.min(lead / TICKS_PER_BEAT, tl.beats.length)
    return this.eventIndex >= tl.events.length && this.beatIndex >= need
  }

  private scheduleEvent(ev: TimelineEvent, when: number): void {
    const dur = ev.ticks * tickSeconds(this.bpm)
    if (ev.midi !== null) this.sink.note(ev.midi, when, dur)
    const opts = this.opts
    this.ui.push({
      at: when,
      run: () => {
        this.active.add(ev)
        opts?.onNoteOn?.(ev)
      },
    })
    this.ui.push({
      at: when + dur,
      run: () => {
        this.active.delete(ev)
        opts?.onNoteOff?.(ev)
      },
    })
  }
}
