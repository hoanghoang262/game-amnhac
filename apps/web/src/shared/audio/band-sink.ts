import { type BandBus, type BandOptions, BandPlayer, type BandSink } from './band'
import { type AudioEngine, audio } from './engine'
import { playPerc } from './percussion'

/** Smoothing for live volume/mute changes (seconds): fast enough to feel instant, slow enough not to click. */
const GAIN_SMOOTH = 0.015

/**
 * Timing health of band playback: every scheduled sound, and those asked for a time already past
 * (they would sound late). Read by the perf e2e test as `window.__vonhacBand`.
 */
export const bandTiming = { scheduled: 0, late: 0, worstLateMs: 0 }
if (typeof window !== 'undefined') {
  ;(window as unknown as { __vonhacBand?: typeof bandTiming }).__vonhacBand = bandTiming
}

function track(now: number, when: number): void {
  bandTiming.scheduled += 1
  const lateMs = (now - when) * 1000
  if (lateMs > 1) {
    bandTiming.late += 1
    bandTiming.worstLateMs = Math.max(bandTiming.worstLateMs, lateMs)
  }
}

interface EngineBus extends BandBus {
  readonly node: GainNode
}

/** The band's sink on the Web Audio engine: one gain node per track feeding the master. */
export function createEngineSink(engine: AudioEngine): BandSink {
  const nodeOf = (bus: BandBus) => (bus as EngineBus).node
  return {
    createBus() {
      const g = engine.graph()
      if (!g) throw new Error('audio not unlocked')
      const node = g.ctx.createGain()
      node.gain.value = 0
      node.connect(g.master)
      return {
        node,
        setGain: (v) => node.gain.setTargetAtTime(v, g.ctx.currentTime, GAIN_SMOOTH),
        dispose: () => {
          // Cut this bus's own voices, drop anything scheduled ahead (perc, clicks) with a short
          // fade, then free the node. Other sound (the piano dock) is untouched.
          engine.cutDest(node)
          const now = g.ctx.currentTime
          node.gain.cancelScheduledValues(now)
          node.gain.setTargetAtTime(0, now, 0.01)
          setTimeout(() => node.disconnect(), 150)
        },
      } as EngineBus
    },
    melody: (bus, timbre, midi, when, duration) => {
      track(engine.now(), when)
      engine.noteWith(timbre, midi, when, duration, nodeOf(bus))
    },
    perc(bus, id, when, accent) {
      const g = engine.graph()
      if (!g) return
      track(g.ctx.currentTime, when)
      playPerc(g.ctx, nodeOf(bus), id, Math.max(when, g.ctx.currentTime), accent)
    },
    click: (bus, strong, when) => {
      track(engine.now(), when)
      engine.click(strong, when, nodeOf(bus))
    },
    latency: () => engine.outputLatency(),
  }
}

/** Shared band transport: the multi-track player on the audio engine and its clock. */
class Band {
  private readonly player = new BandPlayer(createEngineSink(audio), { now: () => audio.now() })

  get playing(): boolean {
    return this.player.playing
  }

  /** Start playing. Call from a user gesture the first time (unlocks audio). */
  play(options: BandOptions): void {
    void audio.unlock()
    this.player.start(options)
  }

  stop(): void {
    this.player.stop()
  }

  setBpm(bpm: number): void {
    this.player.setBpm(bpm)
  }

  setTrack(...args: Parameters<BandPlayer['setTrack']>): void {
    this.player.setTrack(...args)
  }

  setLoop(...args: Parameters<BandPlayer['setLoop']>): void {
    this.player.setLoop(...args)
  }

  /** Make the track buses ahead of Play (no-op while playing or before audio is unlocked). */
  prepare(tracks: readonly string[]): void {
    if (audio.graph()) this.player.prepare(tracks)
  }
}

export const band = new Band()

/** One-off hit for pads / previews (a child taps an instrument). */
export function previewPerc(id: Parameters<typeof playPerc>[2], accent = true): void {
  void audio.unlock()
  const g = audio.graph()
  if (g) playPerc(g.ctx, g.master, id, g.ctx.currentTime + 0.005, accent)
}
