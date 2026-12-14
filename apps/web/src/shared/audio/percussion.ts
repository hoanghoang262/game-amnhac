/**
 * Synthesised classroom percussion (no samples). Every hit is a handful of short-lived nodes that
 * disconnect themselves when they end, so a busy rhythm row never leaves anything dangling.
 */

export const PERC_IDS = [
  'trong',
  'thanh-phach',
  'song-loan',
  'triangle',
  'tambourine',
  'maracas',
  'vo-tay',
  'giam-chan',
] as const
export type PercId = (typeof PERC_IDS)[number]

/** Level of a normal hit relative to an accented (strong beat) one. */
export const SOFT_HIT = 0.62
/** Headroom: several voices summing on one beat (plus the master compressor) must not clip. */
const HEADROOM = 0.55

type Ctx = Pick<
  AudioContext,
  'createOscillator' | 'createGain' | 'createBiquadFilter' | 'createBuffer' | 'createBufferSource'
> & { sampleRate: number }

const noiseCache = new WeakMap<object, AudioBuffer>()

/** One second of white noise, deterministic (every hit of a voice sounds the same) and shared. */
function noiseBuffer(ctx: Ctx): AudioBuffer {
  const hit = noiseCache.get(ctx)
  if (hit) return hit
  const rate = ctx.sampleRate || 44100
  const buf = ctx.createBuffer(1, Math.max(1, Math.floor(rate)), rate)
  const data = buf.getChannelData(0)
  let seed = 22222
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    data[i] = seed / 2147483648 - 1
  }
  noiseCache.set(ctx, buf)
  return buf
}

/** Gain envelope: instant attack to `peak`, exponential fall to silence over `decay`. */
function envelope(ctx: Ctx, dest: AudioNode, t: number, peak: number, decay: number): GainNode {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
  g.connect(dest)
  return g
}

/** Disconnect `nodes` once the source `last` has ended. */
function disposeOnEnd(last: AudioScheduledSourceNode, nodes: AudioNode[]): void {
  last.onended = () => {
    for (const n of nodes) n.disconnect()
  }
}

/** A pitched sine/triangle thump or ring, optionally gliding from `f0` to `f1`. */
function tone(
  ctx: Ctx,
  dest: AudioNode,
  t: number,
  type: OscillatorType,
  f0: number,
  f1: number,
  peak: number,
  decay: number,
): void {
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(f0, t)
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.6)
  const g = envelope(ctx, dest, t, peak, decay)
  osc.connect(g)
  osc.start(t)
  osc.stop(t + decay + 0.02)
  disposeOnEnd(osc, [osc, g])
}

/** A burst of filtered noise. */
function noise(
  ctx: Ctx,
  dest: AudioNode,
  t: number,
  type: BiquadFilterType,
  freq: number,
  q: number,
  peak: number,
  decay: number,
): void {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = envelope(ctx, dest, t, peak, decay)
  src.connect(f)
  f.connect(g)
  src.start(t)
  src.stop(t + decay + 0.02)
  disposeOnEnd(src, [src, f, g])
}

type Hit = (ctx: Ctx, out: AudioNode, t: number, v: number) => void

const VOICES: Record<PercId, Hit> = {
  // Trống: small skin drum, a round thump that drops in pitch plus a soft stick tap.
  trong: (c, o, t, v) => {
    tone(c, o, t, 'sine', 200, 105, 0.7 * v, 0.28)
    tone(c, o, t, 'triangle', 330, 160, 0.2 * v, 0.09)
    noise(c, o, t, 'lowpass', 2200, 0.7, 0.18 * v, 0.03)
  },
  // Thanh phách: two hardwood sticks, a dry double "tok-tak".
  'thanh-phach': (c, o, t, v) => {
    for (const [dt, f] of [
      [0, 1250],
      [0.014, 1700],
    ] as const) {
      tone(c, o, t + dt, 'triangle', f, f * 0.8, 0.5 * v, 0.07)
      noise(c, o, t + dt, 'bandpass', f * 1.4, 6, 0.4 * v, 0.03)
    }
  },
  // Song loan: sprung wooden clapper, a bright "clack" with a short woody ring.
  'song-loan': (c, o, t, v) => {
    tone(c, o, t, 'triangle', 830, 760, 0.2 * v, 0.1)
    tone(c, o, t, 'sine', 1660, 1500, 0.3 * v, 0.07)
    noise(c, o, t, 'bandpass', 3200, 2.5, 0.35 * v, 0.035)
  },
  // Triangle: inharmonic metal partials, bright and ringing but cut to about a second.
  triangle: (c, o, t, v) => {
    const base = 2350
    for (const [r, a, d] of [
      [1, 0.24, 1.0],
      [2.76, 0.155, 0.75],
      [5.4, 0.1, 0.5],
      [8.93, 0.056, 0.3],
    ] as const) {
      tone(c, o, t, 'sine', base * r, base * r, a * v, d)
    }
    noise(c, o, t, 'highpass', 6000, 0.7, 0.085 * v, 0.02)
  },
  // Tambourine (Tem-bơ-rin): jingles (high noise, a quick double shake) over a tiny skin thud.
  tambourine: (c, o, t, v) => {
    noise(c, o, t, 'highpass', 6500, 0.8, 0.42 * v, 0.2)
    noise(c, o, t + 0.035, 'highpass', 7500, 0.8, 0.3 * v, 0.14)
    noise(c, o, t, 'bandpass', 9500, 5, 0.22 * v, 0.28)
    tone(c, o, t, 'sine', 260, 180, 0.2 * v, 0.07)
  },
  // Ma-ra-cát (Maracas): crisp twin bead-shaker swish ("xắc-xắc") with woody gourd resonance.
  maracas: (c, o, t, v) => {
    noise(c, o, t, 'bandpass', 5200, 1.9, 0.48 * v, 0.075)
    noise(c, o, t + 0.018, 'highpass', 7200, 1.1, 0.36 * v, 0.095)
    tone(c, o, t, 'triangle', 920, 680, 0.12 * v, 0.04)
  },
  // Vỗ tay: hand clap, three fast noise bursts then a short tail.
  'vo-tay': (c, o, t, v) => {
    for (const dt of [0, 0.011, 0.023]) noise(c, o, t + dt, 'bandpass', 1300, 1.1, 0.55 * v, 0.012)
    noise(c, o, t + 0.03, 'bandpass', 1100, 1, 0.45 * v, 0.14)
  },
  // Giậm chân: low dull stomp, a short thud with a muffled scuff.
  'giam-chan': (c, o, t, v) => {
    // Body at 150-250 Hz carries on small speakers; the sub stays modest so the compressor does not pump.
    tone(c, o, t, 'sine', 210, 120, 0.6 * v, 0.16)
    tone(c, o, t, 'sine', 95, 62, 0.3 * v, 0.18)
    noise(c, o, t, 'lowpass', 600, 0.8, 0.4 * v, 0.07)
  },
}

/** Play one hit of `id` at audio time `when` into `dest`. `accent` = strong beat (louder). */
export function playPerc(
  ctx: Ctx,
  dest: AudioNode,
  id: PercId,
  when: number,
  accent = false,
): void {
  VOICES[id](ctx, dest, when, HEADROOM * (accent ? 1 : SOFT_HIT))
}
