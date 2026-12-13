import type { InstrumentId } from '@vonhac/contracts'
import { midiToFreq } from '@vonhac/core'
import type { Sink } from './scheduler'

/** Relative strengths of the harmonic partials of the synthesised piano-like voice. */
const MAX_PARTIALS = 8
const MAX_VOICES = 32
const PEAK = 0.22

export type { InstrumentId }

/** Playback timbres: the notebook instruments plus the classroom band's `sao` and `dan-bau`. */
export type TimbreId = InstrumentId | 'sao' | 'dan-bau'

interface Instrument {
  /** Partial ratios and amplitudes. */
  ratios: readonly number[]
  amps: readonly number[]
  /** Decay time (s) for a middle note. */
  decay: (midi: number) => number
  attack: number
  /** Sustained (flute): holds until released instead of dying away. */
  sustained?: boolean
  wave?: OscillatorType
  /** Pitch wobble; `all` puts it on every partial (default: the fundamental only). */
  vibrato?: { rate: number; cents: number; all?: boolean }
  /** Pitch glide into the note: starts `cents` away and settles within `time` seconds. */
  glide?: { cents: number; time: number }
}

const FLUTE_VIBRATO = { rate: 5.2, cents: 6 }

const TIMBRES: Record<TimbreId, Instrument> = {
  piano: {
    ratios: [1, 2, 3, 4, 5, 6],
    amps: [1, 0.55, 0.3, 0.18, 0.1, 0.06],
    decay: (m) => Math.max(0.9, Math.min(3.2, 3.6 - (m - 48) * 0.07)),
    attack: 0.006,
  },
  musicbox: {
    ratios: [1, 4.02, 6.9],
    amps: [1, 0.35, 0.12],
    decay: (m) => Math.max(0.6, 1.6 - (m - 60) * 0.02),
    attack: 0.002,
  },
  xylophone: {
    ratios: [1, 3.93, 9.2],
    amps: [1, 0.5, 0.15],
    decay: () => 0.45,
    attack: 0.002,
    wave: 'triangle',
  },
  flute: {
    ratios: [1, 2, 3],
    amps: [1, 0.18, 0.06],
    decay: () => 6,
    attack: 0.06,
    sustained: true,
    vibrato: FLUTE_VIBRATO,
  },
  // Sáo trúc: airy, mostly fundamental with a touch of 2nd/3rd, slow soft attack, gentle vibrato.
  sao: {
    ratios: [1, 2, 3, 4],
    amps: [1, 0.24, 0.08, 0.03],
    decay: () => 6,
    attack: 0.045,
    sustained: true,
    vibrato: { rate: 5.4, cents: 8 },
  },
  // Đàn bầu: near-sine plucked string that swoops up into the note and keeps a slow wobble.
  'dan-bau': {
    ratios: [1, 2, 3],
    amps: [1, 0.22, 0.07],
    decay: (m) => Math.max(1.2, Math.min(2.4, 2.8 - (m - 55) * 0.05)),
    attack: 0.012,
    vibrato: { rate: 5.6, cents: 16, all: true },
    glide: { cents: -90, time: 0.09 },
  },
}

export interface NotePlayOptions {
  /** Destination AudioNode (default: engine master). */
  dest?: AudioNode
  /** Note velocity 0..1. */
  velocity?: number
  /**
   * Warm sustain toggle (`Ngân`):
   * - `true`: rich resonant sustain tail (~2.7s–3.2s) across all melodic timbres.
   * - `false`: crisp natural decay (~0.55s–0.75s) releasing cleanly shortly after keyup/pointerup.
   * - `undefined`: legacy default timbre envelope (preserves band/score playback unchanged).
   */
  sustain?: boolean
}

interface SustainProfile {
  /** Natural decay (s) when sustain is off. */
  shortDecay: number
  /** Minimum hold (s) on quick taps when sustain is off so notes are crisp without clicking. */
  shortMinHold: number
  /** Damper release fade (s) when sustain is off. */
  shortRelease: number
  /** Warm resonant sustain tail (s) when sustain is on. */
  longDecay: number
  /** Fraction of longDecay where the warm resonant body holds before fading out. */
  longMidRatio: number
  /** Relative gain at the warm resonant body midpoint (0..1). */
  longMidGain: number
}

const SUSTAIN_PROFILES: Record<TimbreId, SustainProfile> = {
  piano: {
    shortDecay: 1.05,
    shortMinHold: 0.28,
    shortRelease: 0.34,
    longDecay: 3.2,
    longMidRatio: 0.34,
    longMidGain: 0.36,
  },
  musicbox: {
    shortDecay: 0.72,
    shortMinHold: 0.28,
    shortRelease: 0.32,
    longDecay: 2.8,
    longMidRatio: 0.32,
    longMidGain: 0.32,
  },
  xylophone: {
    shortDecay: 0.58,
    shortMinHold: 0.25,
    shortRelease: 0.3,
    longDecay: 2.7,
    longMidRatio: 0.33,
    longMidGain: 0.3,
  },
  flute: {
    shortDecay: 6,
    shortMinHold: 0.3,
    shortRelease: 0.28,
    longDecay: 2.8,
    longMidRatio: 0.32,
    longMidGain: 0.34,
  },
  sao: {
    shortDecay: 6,
    shortMinHold: 0.3,
    shortRelease: 0.28,
    longDecay: 2.8,
    longMidRatio: 0.32,
    longMidGain: 0.34,
  },
  'dan-bau': {
    shortDecay: 1.15,
    shortMinHold: 0.38,
    shortRelease: 0.34,
    longDecay: 3.1,
    longMidRatio: 0.35,
    longMidGain: 0.38,
  },
}

/** Expected audible duration (s) for a timbre under sustain on vs off. */
export function sustainDurationFor(timbre: TimbreId, sustain: boolean): number {
  const p = SUSTAIN_PROFILES[timbre]
  return sustain ? p.longDecay : Number((p.shortMinHold + p.shortRelease).toFixed(2))
}

export interface Voice {
  /** Start the release (fade-out) at audio time `when` (default: now). */
  release(when?: number): void
  readonly midi: number
}

interface VoiceInternal extends Voice {
  /** Where the voice is routed (a band track bus, or the master). */
  dest: AudioNode
  stopAt: number
  /** A release or cut was started (it is on its way out). */
  releasing: boolean
  /** Smoothly damp a voice held by sustain when the sustain button/pedal is turned off. */
  damp(): void
  /** Release if sounding, or cancel entirely if it has not started yet (used by stop). */
  cut(): void
}

type CtxCtor = typeof AudioContext

function getCtor(): CtxCtor | undefined {
  if (typeof window === 'undefined') return undefined
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: CtxCtor }).webkitAudioContext
  )
}

/**
 * Synthesised piano-like voice engine on Web Audio. No audio files. The context is created lazily
 * and resumed from a user gesture (`unlock()`), as iPad Safari requires.
 */
export class AudioEngine implements Sink {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private voices: VoiceInternal[] = []
  private volume = 0.9
  private metroVolume = 0.7
  private instrument: InstrumentId = 'piano'
  private sustainOn = false
  private sustained = new Set<VoiceInternal>()
  private stateListeners = new Set<() => void>()

  get supported(): boolean {
    return getCtor() !== undefined
  }

  /** Current audio clock in seconds (0 before the context exists). */
  now(): number {
    return this.ctx?.currentTime ?? 0
  }

  /** Be told when the context starts, suspends or resumes (for the sound chip). Returns unsubscribe. */
  onStateChange(cb: () => void): () => void {
    this.stateListeners.add(cb)
    return () => this.stateListeners.delete(cb)
  }

  get state(): AudioContextState | 'none' {
    return this.ctx?.state ?? 'none'
  }

  /**
   * Create/resume the AudioContext. Call from a user-gesture handler (pointerup, touchend, click,
   * keydown...). Safe to call many times: each call replays a silent buffer, which is what unlocks
   * audio on iOS. Resolves to true once the context is running.
   */
  unlock(): Promise<boolean> {
    const Ctor = getCtor()
    if (!Ctor) return Promise.resolve(false)
    this.create(Ctor)
    const ctx = this.ctx as AudioContext
    const src = ctx.createBufferSource()
    src.buffer = ctx.createBuffer(1, 1, 22050)
    src.connect(ctx.destination)
    src.start(0)
    if (ctx.state === 'running') return Promise.resolve(true)
    return ctx.resume().then(
      () => ctx.state === 'running',
      () => false,
    )
  }

  /**
   * Build the audio graph ahead of the first gesture (idle time after start-up): creating an
   * AudioContext is the slowest step of the first Play on a weak PC. It stays suspended (silent)
   * until `unlock()` resumes it from a gesture.
   */
  prewarm(): void {
    const Ctor = getCtor()
    if (Ctor) this.create(Ctor)
  }

  private create(Ctor: CtxCtor): void {
    // iPad/iPhone: play through the media channel so the mute switch does not silence the piano.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session) {
      try {
        session.type = 'playback'
      } catch {
        /* unsupported value */
      }
    }
    if (!this.ctx) {
      this.ctx = new Ctor({ latencyHint: 'interactive' })
      this.ctx.onstatechange = () => {
        for (const l of this.stateListeners) l()
      }
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.knee.value = 12
      comp.ratio.value = 14
      comp.attack.value = 0.003
      comp.release.value = 0.2
      const master = this.ctx.createGain()
      master.gain.value = this.volume
      master.connect(comp)
      comp.connect(this.ctx.destination)
      this.master = master
    }
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v))
    if (this.master) this.master.gain.value = this.volume
  }

  setMetronomeVolume(v: number): void {
    this.metroVolume = Math.max(0, Math.min(1, v))
  }

  setInstrument(id: InstrumentId): void {
    this.instrument = id
  }

  /** Sustain pedal: released piano-key voices keep ringing until the pedal is lifted. */
  setSustain(on: boolean): void {
    this.sustainOn = on
    if (!on) {
      for (const v of this.sustained) v.damp()
      this.sustained.clear()
    }
  }

  /** Start a note now (piano key down). Release it with `voice.release()`. */
  noteOn(midi: number, velocity = 0.85): Voice | null {
    // Hot path: once the context runs there is nothing to await.
    if (this.ctx?.state !== 'running') void this.unlock()
    const v = this.startVoice(midi, this.now(), velocity)
    if (!v) return null
    // With the pedal down a released key keeps ringing until the pedal comes up.
    const inner = v as VoiceInternal
    const rel = inner.release
    inner.release = (when) => {
      if (this.sustainOn && when === undefined) this.sustained.add(inner)
      else rel(when)
    }
    return inner
  }

  /** Sink: a note at audio time `when` held for `duration` seconds. */
  note(midi: number, when: number, duration: number): void {
    const v = this.startVoice(midi, Math.max(when, this.now()), 0.8)
    v?.release(when + duration)
  }

  /** Sink: metronome click. */
  click(strong: boolean, when: number, dest?: AudioNode): void {
    const ctx = this.ctx
    const master = dest ?? this.master
    if (!ctx || !master) return
    const t = Math.max(when, ctx.currentTime)
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = strong ? 1500 : 1000
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime((strong ? 0.16 : 0.1) * this.metroVolume * 1.4, t + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
    osc.connect(g)
    g.connect(master)
    osc.start(t)
    osc.stop(t + 0.06)
  }

  /** A soft "click" when a building piece snaps into its socket. */
  snap(): void {
    void this.unlock()
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const t = ctx.currentTime + 0.005
    for (const [f, d] of [
      [520, 0],
      [780, 0.07],
    ] as const) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, t + d)
      g.gain.setValueAtTime(0.0001, t + d)
      g.gain.exponentialRampToValueAtTime(0.18, t + d + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.16)
      osc.connect(g)
      g.connect(master)
      osc.start(t + d)
      osc.stop(t + d + 0.18)
    }
  }

  /** Silence everything now (stop button): sounding voices fade out, voices scheduled ahead never start. */
  allOff(): void {
    for (const v of [...this.voices]) v.cut()
  }

  /** Seconds from the audio clock to the speakers (HDMI / Bluetooth lag), 0 if unknown. */
  outputLatency(): number {
    const c = this.ctx
    return c ? c.outputLatency || c.baseLatency || 0 : 0
  }

  /** The Web Audio graph (null until `unlock()` ran): used by the band's percussion and track buses. */
  graph(): { ctx: AudioContext; master: GainNode } | null {
    return this.ctx && this.master ? { ctx: this.ctx, master: this.master } : null
  }

  /** A pitched note with an explicit timbre, routed to `dest` (a track bus; default the master). */
  noteWith(
    timbre: TimbreId,
    midi: number,
    when: number,
    duration: number,
    dest?: AudioNode,
    velocity = 0.8,
    options?: Pick<NotePlayOptions, 'sustain'>,
  ): Voice | null {
    const start = Math.max(when, this.now())
    const sustain = options?.sustain
    const v = this.startVoice(midi, start, velocity, timbre, dest, sustain)
    if (!v) return null
    if (sustain === true) {
      if (TIMBRES[timbre].sustained) {
        // Wind instruments hold a short breath then bloom into their ~2.6s warm resonant tail (~2.85s total).
        v.release(start + Math.min(duration, 0.28))
      } else {
        const targetDur = Math.max(duration, SUSTAIN_PROFILES[timbre].longDecay)
        v.release(start + targetDur)
      }
    } else {
      v.release(when + duration)
    }
    return v
  }

  /**
   * Play an interactive live note with explicit timbre and sustain handling (`Ngân` button).
   * Call `voice.release()` on `pointerup` / `keyup`:
   * - `sustain: false`: crisp natural decay (~0.55s–0.75s) releasing cleanly after keyup.
   * - `sustain: true`: warm resonant sustain tail (~2.7s–3.2s) across piano, xylophone, sao, dan-bau.
   */
  playNote(timbre: TimbreId, midi: number, options?: NotePlayOptions): Voice | null {
    if (this.ctx?.state !== 'running') void this.unlock()
    const sustain = options?.sustain ?? this.sustainOn
    const velocity = options?.velocity ?? 0.85
    const v = this.startVoice(midi, this.now(), velocity, timbre, options?.dest, sustain)
    if (!v) return null
    const baseRelease = v.release
    v.release = (when) => {
      if (sustain && when === undefined) {
        this.sustained.add(v)
        if (TIMBRES[timbre].sustained) {
          // Wind instruments (sao/flute) bloom into a warm resonant echo tail on keyup instead of droning forever.
          baseRelease(when)
        }
        return
      }
      baseRelease(when)
    }
    return v
  }

  /** Cut only the voices routed to `dest` (a band track bus); the piano dock keeps ringing. */
  cutDest(dest: AudioNode): void {
    for (const v of [...this.voices]) if (v.dest === dest) v.cut()
  }

  private startVoice(
    midi: number,
    start: number,
    velocity: number,
    timbre: TimbreId = this.instrument,
    dest?: AudioNode,
    sustain?: boolean,
  ): VoiceInternal | null {
    const ctx = this.ctx
    const master = dest ?? this.master
    if (!ctx || !master) return null
    this.voices = this.voices.filter((v) => v.stopAt > ctx.currentTime)
    if (this.voices.length >= MAX_VOICES) {
      // Steal the oldest voice that is still held; ones already fading out are almost gone anyway.
      const victim = this.voices.find((v) => !v.releasing) ?? this.voices[0]
      victim?.damp()
      this.sustained.delete(victim as VoiceInternal)
    }

    const inst = TIMBRES[timbre]
    const profile = SUSTAIN_PROFILES[timbre]
    const freq = midiToFreq(midi)
    const decay =
      sustain === true
        ? profile.longDecay
        : sustain === false
          ? profile.shortDecay
          : inst.decay(midi)
    const out = ctx.createGain()
    // Separate gain for the release so cancelling it never disturbs the decay envelope on `out`.
    const rel = ctx.createGain()
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 0.4
    const bright = Math.min(9000, 1800 + freq * 6)
    lp.frequency.setValueAtTime(bright, start)
    if (sustain === true) {
      lp.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 1.8), start + decay * 0.85)
    } else {
      lp.frequency.exponentialRampToValueAtTime(Math.max(500, freq * 1.5), start + decay * 0.8)
    }
    out.gain.setValueAtTime(0.0001, start)
    out.gain.linearRampToValueAtTime(PEAK * velocity, start + inst.attack)
    if (!inst.sustained) {
      if (sustain === true) {
        const midTime = Math.max(start + inst.attack + 0.05, start + decay * profile.longMidRatio)
        out.gain.exponentialRampToValueAtTime(PEAK * velocity * profile.longMidGain, midTime)
        out.gain.exponentialRampToValueAtTime(PEAK * velocity * 0.001, start + decay)
      } else {
        out.gain.exponentialRampToValueAtTime(PEAK * velocity * 0.0008, start + decay)
      }
    }
    lp.connect(out)
    out.connect(rel)
    rel.connect(master)

    const oscs: OscillatorNode[] = []
    const extras: OscillatorNode[] = []
    let ended = 0
    const cleanup = () => {
      lp.disconnect()
      out.disconnect()
      rel.disconnect()
      this.voices = this.voices.filter((v) => v !== voice)
      this.sustained.delete(voice)
    }
    inst.ratios.slice(0, MAX_PARTIALS).forEach((ratio, i) => {
      const amp = inst.amps[i] ?? 0.05
      const pf = freq * ratio
      if (pf > 12000) return
      const osc = ctx.createOscillator()
      osc.type = inst.wave ?? 'sine'
      osc.frequency.value = pf
      osc.detune.value = (i % 2 === 0 ? 1 : -1) * 2
      if (inst.glide) {
        osc.detune.setValueAtTime(inst.glide.cents, start)
        osc.detune.linearRampToValueAtTime(0, start + inst.glide.time)
      }
      if (inst.vibrato && (i === 0 || inst.vibrato.all)) {
        const lfo = ctx.createOscillator()
        const depth = ctx.createGain()
        lfo.frequency.value = inst.vibrato.rate
        depth.gain.value = inst.vibrato.cents
        lfo.connect(depth)
        depth.connect(osc.detune)
        lfo.start(start)
        extras.push(lfo)
      }
      const g = ctx.createGain()
      g.gain.setValueAtTime(amp, start)
      if (!inst.sustained) {
        if (sustain === true) {
          // Keep xylophone's high mallet-clack partial crisp while fundamental & warm overtones ring.
          const partialDecay = timbre === 'xylophone' && i >= 2 ? 0.45 : decay / (1 + i * 0.45)
          g.gain.exponentialRampToValueAtTime(amp * 0.06, start + partialDecay)
        } else {
          g.gain.exponentialRampToValueAtTime(amp * 0.05, start + decay / (1 + i * 0.6))
        }
      }
      osc.connect(g)
      g.connect(lp)
      osc.onended = () => {
        osc.disconnect()
        g.disconnect()
        ended += 1
        if (ended === oscs.length) cleanup()
      }
      osc.start(start)
      // A sustained voice (flute) is only stopped by its release, so it never cuts off while held.
      if (!inst.sustained) osc.stop(start + decay + 0.1)
      oscs.push(osc)
    })

    let released = false
    const stopOscs = (at: number) => {
      for (const o of [...oscs, ...extras]) {
        try {
          o.stop(at)
        } catch {
          /* already stopped */
        }
      }
    }
    const baseRelease = (when = ctx.currentTime) => {
      if (released) return
      released = true
      voice.releasing = true
      if (sustain === true && inst.sustained) {
        const t = Math.max(when, start + 0.22)
        const tail = Math.max(2.4, profile.longDecay - 0.2)
        rel.gain.setValueAtTime(1, t)
        rel.gain.exponentialRampToValueAtTime(profile.longMidGain, t + tail * profile.longMidRatio)
        rel.gain.exponentialRampToValueAtTime(0.0005, t + tail)
        stopOscs(t + tail + 0.04)
        voice.stopAt = Math.min(voice.stopAt, t + tail + 0.04)
        return
      }
      if (sustain === true) {
        const t = Math.max(when, start + profile.longDecay - 0.18)
        rel.gain.setValueAtTime(1, t)
        rel.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
        stopOscs(t + 0.22)
        voice.stopAt = Math.min(voice.stopAt, t + 0.22)
        return
      }
      if (sustain === false) {
        const t = Math.max(when, start + profile.shortMinHold)
        const fade = profile.shortRelease
        rel.gain.setValueAtTime(1, t)
        rel.gain.exponentialRampToValueAtTime(0.0001, t + fade)
        stopOscs(t + fade + 0.02)
        voice.stopAt = Math.min(voice.stopAt, t + fade + 0.02)
        return
      }
      const t = Math.max(when, start + 0.01)
      rel.gain.setValueAtTime(1, t)
      rel.gain.exponentialRampToValueAtTime(0.0001, t + 0.14)
      stopOscs(t + 0.16)
      voice.stopAt = Math.min(voice.stopAt, t + 0.16)
    }
    const voice: VoiceInternal = {
      midi,
      dest: master,
      stopAt: inst.sustained ? Number.POSITIVE_INFINITY : start + decay + 0.1,
      releasing: false,
      release: baseRelease,
      damp: () => {
        const now = ctx.currentTime
        if (!released && sustain === undefined) {
          baseRelease(now)
          return
        }
        released = true
        voice.releasing = true
        const cur = Math.max(0.0001, rel.gain.value || 1)
        rel.gain.cancelScheduledValues(now)
        rel.gain.setValueAtTime(cur, now)
        rel.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
        stopOscs(now + 0.18)
        voice.stopAt = Math.min(voice.stopAt, now + 0.18)
      },
      cut: () => {
        const now = ctx.currentTime
        if (start > now) {
          released = true
          voice.releasing = true
          rel.gain.cancelScheduledValues(0)
          rel.gain.setValueAtTime(0, now)
          stopOscs(now)
          voice.stopAt = now
        } else {
          // Sounding (possibly with a release already scheduled): fade out fast right now.
          released = true
          voice.releasing = true
          const cur = Math.max(0.0001, rel.gain.value || 1)
          rel.gain.cancelScheduledValues(now)
          rel.gain.setValueAtTime(cur, now)
          rel.gain.exponentialRampToValueAtTime(0.0001, now + 0.06)
          stopOscs(now + 0.08)
          voice.stopAt = now + 0.08
        }
      },
    }

    this.voices.push(voice)
    return voice
  }
}

export const audio = new AudioEngine()
