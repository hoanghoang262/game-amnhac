import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bandHeadroomGain, createEngineSink } from './band-sink'
import { AudioEngine } from './engine'

function param() {
  const calls: string[] = []
  return {
    value: 0,
    calls,
    setValueAtTime: () => calls.push('set'),
    linearRampToValueAtTime: () => calls.push('lin'),
    exponentialRampToValueAtTime: () => calls.push('exp'),
    cancelScheduledValues: () => calls.push('cancel'),
    setTargetAtTime: (v: number) => calls.push(`target${v}`),
  }
}

function fakeNode(): Record<string, unknown> {
  return {
    gain: param(),
    frequency: param(),
    detune: param(),
    Q: param(),
    connect: () => undefined,
    disconnect: () => undefined,
    start: () => undefined,
    stop: () => undefined,
  }
}

class FakeCtx {
  currentTime = 0
  state = 'running'
  sampleRate = 8000
  outputLatency = 0.12
  baseLatency = 0.01
  destination = fakeNode()
  onstatechange = null
  nodes: Record<string, unknown>[] = []
  private mk = () => {
    const n = fakeNode()
    this.nodes.push(n)
    return n
  }
  createOscillator = this.mk
  createGain = this.mk
  createBiquadFilter = this.mk
  createDynamicsCompressor = () => {
    const n = this.mk()
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = param()
    return n
  }
  createBufferSource = this.mk
  createBuffer = () => ({ getChannelData: () => new Float32Array(8) })
  resume = () => Promise.resolve()
}

let ctx: FakeCtx
beforeEach(() => {
  vi.useFakeTimers()
  ctx = new FakeCtx()
  class Ctor {
    constructor() {
      Object.assign(this, ctx)
    }
  }
  ;(globalThis as unknown as Record<string, unknown>).window = { AudioContext: Ctor }
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true })
})
afterEach(() => {
  vi.useRealTimers()
  delete (globalThis as unknown as Record<string, unknown>).window
})

describe('engine band sink', () => {
  it('disposing a bus cuts only its own voices and fades the bus out', () => {
    const e = new AudioEngine()
    void e.unlock()
    const sink = createEngineSink(e)
    const bus = sink.createBus()
    const other = sink.createBus()
    sink.melody(bus, 'sao', 64, 0.1, 5)
    sink.melody(other, 'sao', 67, 0.1, 5)
    const dock = e.noteOn(72)
    const voices = (e as unknown as { voices: { stopAt: number; midi: number }[] }).voices
    bus.dispose()
    const state = Object.fromEntries(voices.map((v) => [v.midi, v.stopAt < 1]))
    expect(state).toEqual({ 64: true, 67: false, 72: false })
    expect(dock).not.toBeNull()
    const gain = (bus as unknown as { node: { gain: ReturnType<typeof param> } }).node.gain
    expect(gain.calls).toEqual(expect.arrayContaining(['cancel', 'target0']))
    vi.advanceTimersByTime(200)
  })

  it('count-in clicks go to the given bus and latency comes from the context', () => {
    const e = new AudioEngine()
    void e.unlock()
    const sink = createEngineSink(e)
    const bus = sink.createBus()
    const before = ctx.nodes.length
    sink.click(bus, true, 0.2)
    expect(ctx.nodes.length).toBeGreaterThan(before)
    expect(sink.latency?.()).toBeCloseTo(0.12)
    bus.dispose()
  })

  it('applies headroom scaling across 6 simultaneous band buses (3 melodies + 3 percussion) and restores on dispose', () => {
    expect(bandHeadroomGain(1)).toBe(1)
    expect(bandHeadroomGain(2)).toBe(1)
    expect(bandHeadroomGain(3)).toBeCloseTo(Math.sqrt(2 / 3))
    expect(bandHeadroomGain(6)).toBeCloseTo(Math.sqrt(2 / 6))

    const e = new AudioEngine()
    void e.unlock()
    const sink = createEngineSink(e)
    const before = ctx.nodes.length
    const buses = Array.from({ length: 6 }, () => sink.createBus())
    // First newly created node is the shared band submix GainNode
    const mixNode = ctx.nodes[before] as { gain: ReturnType<typeof param> }
    expect(mixNode.gain.calls.at(-1)).toBe(`target${bandHeadroomGain(6)}`)

    // Disposing all 6 buses (plus an extra idempotent dispose) restores headroom to 1
    for (const b of buses) b.dispose()
    buses[0]?.dispose()
    expect(mixNode.gain.calls.at(-1)).toBe('target1')
    vi.advanceTimersByTime(200)
  })
})
