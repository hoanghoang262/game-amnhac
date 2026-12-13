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

/**
 * Equal-power submix headroom scaling so up to 3 simultaneous melodies + 3 percussion tracks
 * sum cleanly without clipping or over-driving the master compressor.
 */
export function bandHeadroomGain(activeBuses: number): number {
  return activeBuses <= 2 ? 1 : Math.min(1, 1 / Math.sqrt(activeBuses / 2))
}

/** The band's sink on the Web Audio engine: one gain node per track feeding a headroom submix bus. */
export function createEngineSink(engine: AudioEngine): BandSink {
  const nodeOf = (bus: BandBus) => (bus as EngineBus).node
  let mixNode: GainNode | null = null
  let mixCtx: AudioContext | null = null
  let activeBuses = 0

  const ensureMix = (g: { ctx: AudioContext; master: GainNode }): GainNode => {
    if (!mixNode || mixCtx !== g.ctx) {
      mixNode = g.ctx.createGain()
      mixNode.gain.value = 1
      mixNode.connect(g.master)
      mixCtx = g.ctx
      activeBuses = 0
    }
    return mixNode
  }

  return {
    createBus() {
      const g = engine.graph()
      if (!g) throw new Error('audio not unlocked')
      const mix = ensureMix(g)
      const node = g.ctx.createGain()
      node.gain.value = 0
      node.connect(mix)
      activeBuses += 1
      mix.gain.setTargetAtTime(bandHeadroomGain(activeBuses), g.ctx.currentTime, GAIN_SMOOTH)
      let disposed = false
      return {
        node,
        setGain: (v) => node.gain.setTargetAtTime(v, g.ctx.currentTime, GAIN_SMOOTH),
        dispose: () => {
          if (disposed) return
          disposed = true
          // Cut this bus's own voices, drop anything scheduled ahead (perc, clicks) with a short
          // fade, then free the node. Other sound (the piano dock) is untouched.
          engine.cutDest(node)
          const now = g.ctx.currentTime
          node.gain.cancelScheduledValues(now)
          node.gain.setTargetAtTime(0, now, 0.01)
          activeBuses = Math.max(0, activeBuses - 1)
          mix.gain.setTargetAtTime(bandHeadroomGain(activeBuses), now, GAIN_SMOOTH)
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
