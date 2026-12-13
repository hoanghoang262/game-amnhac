import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AudioEngine, sustainDurationFor, type TimbreId } from './engine'

/** A permissive fake node: any property is a param-like function, so the engine never throws. */
function node(): unknown {
  const fn = () => undefined
  const target = Object.assign(fn, { value: 0 })
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return (t as unknown as Record<string | symbol, unknown>)[k]
      if (k === 'connect') return () => undefined
      return node()
    },
    set(t, k, v) {
      ;(t as unknown as Record<string | symbol, unknown>)[k] = v
      return true
    },
    apply: () => undefined,
  })
}

class FakeCtx {
  currentTime = 0
  state = 'running'
  destination = node()
  onstatechange: (() => void) | null = null
  createOscillator = () => node()
  createGain = () => node()
  createBiquadFilter = () => node()
  createDynamicsCompressor = () => node()
  createBuffer = () => node()
  createBufferSource = () => node()
  resume = () => Promise.resolve()
}

interface Inner {
  releasing: boolean
  stopAt: number
}
const internals = (e: AudioEngine) => e as unknown as { sustained: Set<unknown>; voices: Inner[] }

beforeEach(() => {
  const g = globalThis as unknown as Record<string, unknown>
  g.window = { AudioContext: FakeCtx }
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true })
})
afterEach(() => {
  const g = globalThis as unknown as Record<string, unknown>
  delete g.window
})

describe('AudioEngine voices', () => {
  it('sustain pedal keeps released key voices until the pedal comes up', async () => {
    const e = new AudioEngine()
    await e.unlock()
    e.setSustain(true)
    const v = e.noteOn(60)
    v?.release()
    expect(internals(e).sustained.size).toBe(1)
    e.setSustain(false)
    expect(internals(e).sustained.size).toBe(0)
  })
  it('a sustained instrument (flute) is not cut off by a timer while held', async () => {
    const e = new AudioEngine()
    await e.unlock()
    e.setInstrument('flute')
    e.noteOn(67)
    expect(internals(e).voices[0]?.stopAt).toBe(Number.POSITIVE_INFINITY)
    e.setInstrument('piano')
    e.noteOn(67)
    expect(Number.isFinite(internals(e).voices[1]?.stopAt)).toBe(true)
  })
  it('stealing takes the oldest voice that is still held, not one already releasing', async () => {
    const e = new AudioEngine()
    await e.unlock()
    e.setInstrument('flute')
    const vs = Array.from({ length: 32 }, (_, i) => e.noteOn(48 + (i % 30)))
    vs[0]?.release()
    e.noteOn(60)
    const inner = internals(e).voices
    expect(inner[0]?.releasing).toBe(true)
    expect(inner[1]?.releasing).toBe(true)
  })

  it('applies crisp short decay when sustain is off and lush 2.6s–3.2s sustain tail across all 4 melodic timbres', async () => {
    const melodicTimbres: readonly TimbreId[] = ['piano', 'xylophone', 'sao', 'dan-bau']

    for (const timbre of melodicTimbres) {
      expect(sustainDurationFor(timbre, false)).toBeGreaterThanOrEqual(0.55)
      expect(sustainDurationFor(timbre, false)).toBeLessThanOrEqual(0.75)
      expect(sustainDurationFor(timbre, true)).toBeGreaterThanOrEqual(2.6)
      expect(sustainDurationFor(timbre, true)).toBeLessThanOrEqual(3.2)

      // Live playNote + quick release: sustain=false vs sustain=true
      const shortEngine = new AudioEngine()
      await shortEngine.unlock()
      const shortVoice = shortEngine.playNote(timbre, 60, { sustain: false })
      shortVoice?.release()
      const shortStopAt = internals(shortEngine).voices[0]?.stopAt ?? 0

      const longEngine = new AudioEngine()
      await longEngine.unlock()
      longEngine.setSustain(true)
      const longVoice = longEngine.playNote(timbre, 60, { sustain: true })
      longVoice?.release()
      const longStopAt = internals(longEngine).voices[0]?.stopAt ?? 0

      // Sustain OFF: crisp release around 0.55s–0.76s
      expect(shortStopAt).toBeGreaterThanOrEqual(0.55)
      expect(shortStopAt).toBeLessThanOrEqual(0.8)
      // Sustain ON: unmistakable resonant tail >= 2.7s (3.5x–5x longer)
      expect(longStopAt).toBeGreaterThanOrEqual(2.7)
      expect(longStopAt).toBeLessThanOrEqual(3.4)
      expect(longStopAt - shortStopAt).toBeGreaterThanOrEqual(2.0)

      // Turning sustain off damps sustained voices cleanly
      expect(internals(longEngine).sustained.size).toBe(1)
      longEngine.setSustain(false)
      expect(internals(longEngine).sustained.size).toBe(0)
      expect(internals(longEngine).voices[0]?.stopAt).toBeLessThanOrEqual(0.25)

      // Scheduled noteWith also honors sustain option cleanly
      const previewShort = new AudioEngine()
      await previewShort.unlock()
      previewShort.noteWith(timbre, 72, 0, 0.65, undefined, 0.8, { sustain: false })
      const previewLong = new AudioEngine()
      await previewLong.unlock()
      previewLong.noteWith(timbre, 72, 0, 2.8, undefined, 0.8, { sustain: true })
      const pShortStop = internals(previewShort).voices[0]?.stopAt ?? 0
      const pLongStop = internals(previewLong).voices[0]?.stopAt ?? 0
      expect(pLongStop).toBeGreaterThanOrEqual(2.7)
      expect(pLongStop - pShortStop).toBeGreaterThanOrEqual(1.6)
    }
  })
})
