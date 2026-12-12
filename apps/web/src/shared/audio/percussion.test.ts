import { describe, expect, it } from 'vitest'
import { AudioEngine } from './engine'
import { PERC_IDS, playPerc } from './percussion'

/** Counts created nodes; sources "end" on demand so disposal can be checked. */
function fakeCtx() {
  const live = new Set<object>()
  const sources: { onended: (() => void) | null }[] = []
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  })
  const mk = (extra: object = {}) => {
    const n: Record<string, unknown> = {
      connect: () => undefined,
      disconnect() {
        live.delete(n)
      },
      gain: param(),
      frequency: param(),
      detune: param(),
      Q: param(),
      start() {},
      stop() {},
      onended: null,
      ...extra,
    }
    live.add(n)
    return n
  }
  const ctx = {
    sampleRate: 8000,
    createOscillator: () => {
      const n = mk()
      sources.push(n as never)
      return n
    },
    createBufferSource: () => {
      const n = mk()
      sources.push(n as never)
      return n
    },
    createGain: () => mk(),
    createBiquadFilter: () => mk(),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8000) }),
  }
  return { ctx: ctx as never, live, sources }
}

describe('percussion', () => {
  it('builds a voice for every PercId and cleans up when its sources end', () => {
    for (const id of PERC_IDS) {
      for (const accent of [true, false]) {
        const f = fakeCtx()
        const dest = { connect: () => undefined } as never
        playPerc(f.ctx, dest, id, 1, accent)
        expect(f.sources.length, id).toBeGreaterThan(0)
        for (const s of f.sources) s.onended?.()
        expect(f.live.size, id).toBe(0)
      }
    }
  })
})

describe('engine timbres', () => {
  it('plays xylophone, sao and dan-bau notes into a custom destination', () => {
    const g = globalThis as unknown as Record<string, unknown>
    const f = fakeCtx()
    const ctx = {
      ...(f.ctx as object),
      currentTime: 0,
      state: 'running',
      destination: {},
      createDynamicsCompressor: () => ({
        threshold: {},
        knee: {},
        ratio: {},
        attack: {},
        release: {},
        connect() {},
      }),
      resume: () => Promise.resolve(),
    }
    class FakeCtor {
      constructor() {
        Object.assign(this, ctx)
      }
    }
    g.window = { AudioContext: FakeCtor }
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true })
    const e = new AudioEngine()
    void e.unlock()
    const graph = e.graph()
    expect(graph).not.toBeNull()
    for (const t of ['piano', 'xylophone', 'sao', 'dan-bau'] as const) {
      const before = f.sources.length
      e.noteWith(t, 64, 0.1, 0.5, graph?.master)
      expect(f.sources.length, t).toBeGreaterThan(before)
    }
    delete g.window
  })
})
