import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AudioEngine } from './engine'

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
})
