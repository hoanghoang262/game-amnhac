import { describe, expect, it } from 'vitest'
import { type BandBus, BandPlayer, type BandSink, type PlayEvent } from './band'
import type { TimbreId } from './engine'
import type { PercId } from './percussion'

const ev = (
  track: string,
  tick: number,
  ticks: number,
  extra: Partial<PlayEvent> = {},
): PlayEvent => ({
  time: 0,
  duration: 0,
  tick,
  ticks,
  track,
  midi: 60,
  bar: Math.floor(tick / 16),
  index: 0,
  ...extra,
})

function setup(events: PlayEvent[]) {
  let t = 0
  let latency = 0
  const log: { kind: string; track?: string; when: number; arg?: unknown; dur?: number }[] = []
  const buses: { id: number; gain: number; disposed: boolean }[] = []
  const sink: BandSink = {
    createBus() {
      const b = { id: buses.length, gain: -1, disposed: false }
      buses.push(b)
      return {
        id: b.id,
        setGain: (v: number) => {
          b.gain = v
        },
        dispose: () => {
          b.disposed = true
        },
      } as BandBus
    },
    melody: (bus, timbre: TimbreId, midi, when, dur) =>
      log.push({
        kind: 'm',
        track: String((bus as unknown as { id: number }).id),
        when,
        arg: [timbre, midi],
        dur,
      }),
    perc: (bus, id: PercId, when, accent) =>
      log.push({
        kind: 'p',
        track: String((bus as unknown as { id: number }).id),
        when,
        arg: [id, accent],
      }),
    click: (bus, strong, when) =>
      log.push({
        kind: 'c',
        track: String((bus as unknown as { id: number }).id),
        when,
        arg: strong,
      }),
    latency: () => latency,
  }
  const player = new BandPlayer(
    sink,
    { now: () => t },
    () => 0 as never,
    () => {},
  )
  const advance = (to: number) => {
    while (t < to) {
      t += 0.025
      player.pump()
    }
  }
  return {
    player,
    log,
    buses,
    advance,
    now: () => t,
    setLatency: (v: number) => {
      latency = v
    },
    events,
  }
}

// 120 bpm: a tick (sixteenth) is 0.125 s.
describe('BandPlayer', () => {
  it('schedules tracks interleaved in tick order with the right timing', () => {
    const events = [
      ev('r1', 4, 2, { midi: null, perc: 'trong' }),
      ev('melody', 0, 4),
      ev('r1', 0, 2, { midi: null, perc: 'vo-tay' }),
      ev('melody', 4, 4, { midi: 62 }),
    ]
    const s = setup(events)
    s.player.start({ events, bpm: 120 })
    s.advance(2)
    const t0 = s.log[0]?.when ?? 0
    expect(
      s.log.map((l) => `${l.kind}${l.when - t0 < 0.01 ? 0 : Math.round((l.when - t0) * 8)}`),
    ).toEqual(['m0', 'p0', 'p4', 'm4'])
    expect(s.log[0]?.dur).toBeCloseTo(0.5)
    expect(s.buses).toHaveLength(2)
    s.player.stop()
  })

  it('re-times from the current tick when the tempo changes, without moving scheduled notes', () => {
    const events = [0, 4, 8, 12, 16, 20].map((tk) => ev('melody', tk, 4))
    const s = setup(events)
    s.player.start({ events, bpm: 120 })
    s.advance(0.3)
    const before = s.log.length
    expect(before).toBeGreaterThan(0)
    const firstTimes = s.log.map((l) => l.when)
    s.player.setBpm(60)
    s.advance(6)
    expect(s.log.slice(0, before).map((l) => l.when)).toEqual(firstTimes)
    const gaps = s.log.slice(before - 1).map((l, i, a) => (a[i + 1]?.when ?? 0) - l.when)
    // After the change each quarter lasts 1 s.
    expect(gaps[gaps.length - 2]).toBeCloseTo(1)
    expect(s.log.map((l) => l.when)).toEqual([...s.log.map((l) => l.when)].sort((a, b) => a - b))
    s.player.stop()
  })

  it('applies volume, mute and solo live to the track buses', () => {
    const events = [ev('melody', 0, 4), ev('r1', 0, 4, { midi: null, perc: 'trong' })]
    const s = setup(events)
    s.player.start({ events, bpm: 120, tracks: { melody: { volume: 0.5 }, r1: { volume: 0.9 } } })
    const [m, r] = s.buses
    expect([m?.gain, r?.gain]).toEqual([0.5, 0.9])
    s.player.setTrack('melody', { muted: true })
    expect(m?.gain).toBe(0)
    s.player.setTrack('melody', { muted: false, volume: 0.3 })
    expect(m?.gain).toBe(0.3)
    s.player.setTrack('r1', { solo: true })
    expect([m?.gain, r?.gain]).toEqual([0, 0.9])
    s.player.setTrack('melody', { solo: true })
    expect([m?.gain, r?.gain]).toEqual([0.3, 0.9])
    s.player.stop()
  })

  it('uses the per-track instrument and the accent callback', () => {
    const events = [
      ev('melody', 0, 4),
      ev('r1', 0, 2, { midi: null, perc: 'trong' }),
      ev('r1', 4, 2, { midi: null, perc: 'trong' }),
      ev('r1', 8, 2, { midi: null, perc: 'trong', rest: true }),
    ]
    const s = setup(events)
    s.player.start({
      events,
      bpm: 120,
      tracks: { melody: { instrument: 'dan-bau' } },
      isAccent: (e) => e.tick === 0,
    })
    s.advance(2)
    expect(s.log.filter((l) => l.kind === 'm').map((l) => l.arg)).toEqual([['dan-bau', 60]])
    expect(s.log.filter((l) => l.kind === 'p').map((l) => l.arg)).toEqual([
      ['trong', true],
      ['trong', false],
    ])
    s.player.stop()
  })

  it('loops a range, skipping events outside it and clipping to its end', () => {
    const events = [ev('melody', 0, 4), ev('melody', 4, 4), ev('melody', 8, 8), ev('melody', 16, 4)]
    const s = setup(events)
    s.player.start({ events, bpm: 120, loop: { from: 4, to: 12 } })
    s.advance(3)
    const picks = s.log.map((l) => Math.round((l.when - (s.log[0]?.when ?? 0)) * 8))
    expect(picks.slice(0, 5)).toEqual([0, 4, 8, 12, 16])
    expect(s.log[1]?.dur).toBeCloseTo(0.5) // tick 8 event clipped from 8 ticks to 4
    expect(s.player.playing).toBe(true)
    s.player.stop()
  })

  it('plays a count-in first and fires UI callbacks in order, then onEnd once', () => {
    const events = [ev('melody', 0, 4), ev('melody', 16, 4, { bar: 1 })]
    const s = setup(events)
    const seen: string[] = []
    let ends = 0
    s.player.start({
      events,
      bpm: 120,
      countInBeats: 2,
      onCountIn: (b) => seen.push(`ci${b}`),
      onBar: (b) => seen.push(`bar${b}`),
      onEvent: (e) => seen.push(`on${e.tick}`),
      onEventEnd: (e) => seen.push(`off${e.tick}`),
      onEnd: () => {
        ends += 1
      },
    })
    s.advance(6)
    expect(s.log.slice(0, 2).map((l) => [l.kind, l.arg])).toEqual([
      ['c', true],
      ['c', false],
    ])
    expect(seen).toEqual(['ci1', 'ci2', 'bar0', 'on0', 'off0', 'bar1', 'on16', 'off16'])
    expect(ends).toBe(1)
    expect(s.player.playing).toBe(false)
  })

  it('stop cuts sound, disposes every bus and closes lit events', () => {
    const events = [ev('melody', 0, 16), ev('r1', 0, 16, { midi: null, perc: 'trong' })]
    const s = setup(events)
    const off: number[] = []
    let ends = 0
    s.player.start({ events, bpm: 120, onEventEnd: (e) => off.push(e.tick), onEnd: () => ends++ })
    s.advance(0.5)
    s.player.stop()
    expect(s.buses.every((b) => b.disposed)).toBe(true)
    expect(off).toHaveLength(2)
    expect(ends).toBe(1)
    const n = s.log.length
    s.advance(3)
    expect(s.log.length).toBe(n)
  })

  it('ignores an empty or inverted live loop instead of hanging', () => {
    const events = [ev('melody', 0, 4), ev('melody', 4, 4), ev('melody', 8, 4)]
    const s = setup(events)
    s.player.start({ events, bpm: 120, loop: { from: 0, to: 12 } })
    s.player.setLoop({ from: 8, to: 8 })
    s.player.setLoop({ from: 10, to: 2 })
    s.advance(1) // would never return if the pump spun
    expect(s.player.playing).toBe(true)
    s.player.stop()
  })

  it('setLoop(null) plays on to the total, not the old loop end', () => {
    const events = [0, 4, 8, 12, 16].map((tk) => ev('melody', tk, 4))
    const s = setup(events)
    s.player.start({ events, bpm: 120, loop: { from: 0, to: 8 } })
    s.advance(0.5)
    s.player.setLoop(null)
    s.advance(6)
    expect(s.player.playing).toBe(false)
    expect(s.log.some((l) => (l.arg as [string, number])[1] === 60 && l.when > 0)).toBe(true)
    expect(s.log.length).toBeGreaterThanOrEqual(5)
    // setLoop({from}) without `to` loops to the total
    const s2 = setup(events)
    s2.player.start({ events, bpm: 120 })
    s2.player.setLoop({ from: 4 })
    s2.advance(4)
    expect(s2.player.playing).toBe(true)
    s2.player.stop()
  })

  it('a loop end moved behind the cursor wraps at once, never into the past', () => {
    const events = [0, 4, 8, 12].map((tk) => ev('melody', tk, 4))
    const s = setup(events)
    s.player.start({ events, bpm: 120 })
    s.advance(1.2) // cursor now around tick 8
    const n = s.log.length
    s.player.setLoop({ from: 0, to: 4 })
    s.advance(1.5)
    const fresh = s.log.slice(n).map((l) => l.when)
    expect(fresh.every((w) => w >= 1.2 - 0.001)).toBe(true)
    expect(fresh.length).toBeLessThan(20)
    s.player.stop()
  })

  it('routes count-in clicks through a bus that stop disposes', () => {
    const events = [ev('melody', 0, 4)]
    const s = setup(events)
    s.player.start({ events, bpm: 120, countInBeats: 2, beatTicks: 6 })
    s.advance(1)
    const clicks = s.log.filter((l) => l.kind === 'c')
    expect(clicks).toHaveLength(2)
    expect(clicks[1]?.when).toBeCloseTo((clicks[0]?.when ?? 0) + 6 * 0.125)
    expect(s.buses).toHaveLength(2)
    s.player.stop()
    expect(s.buses.every((b) => b.disposed)).toBe(true)
  })

  it('keeps track settings made before start', () => {
    const events = [ev('melody', 0, 4), ev('r1', 0, 4, { midi: null, perc: 'trong' })]
    const s = setup(events)
    s.player.setTrack('melody', { muted: true, instrument: 'sao' })
    s.player.setTrack('r1', { volume: 0.4 })
    s.player.start({ events, bpm: 120, tracks: { r1: { solo: true } } })
    const [m, r] = s.buses
    expect([m?.gain, r?.gain]).toEqual([0, 0.4])
    s.advance(1)
    expect(s.log.find((l) => l.kind === 'm')?.arg).toEqual(['sao', 60])
    s.player.stop()
  })

  it('delays UI callbacks by the output latency', () => {
    const events = [ev('melody', 0, 4)]
    const s = setup(events)
    s.setLatency(0.2)
    let at = -1
    s.player.start({ events, bpm: 120, onEvent: () => (at = s.now()) })
    s.advance(1)
    expect(at - (s.log[0]?.when ?? 0)).toBeGreaterThanOrEqual(0.2 - 0.001)
  })

  it('plays 3 simultaneous melodic tracks + 3 percussion tracks on dedicated buses with independent timbres, volumes and mutes', () => {
    const events: PlayEvent[] = [
      ev('melody', 0, 4, { midi: 60, instrument: 'piano' }),
      ev('m2', 0, 4, { midi: 64, instrument: 'sao' }),
      ev('m3', 0, 4, { midi: 67, instrument: 'dan-bau' }),
      ev('r1', 0, 4, { midi: null, perc: 'trong' }),
      ev('r2', 0, 4, { midi: null, perc: 'thanh-phach' }),
      ev('r3', 0, 4, { midi: null, perc: 'song-loan' }),
      ev('melody', 4, 4, { midi: 62, instrument: 'piano' }),
      ev('m2', 4, 4, { midi: 65, instrument: 'sao' }),
      ev('m3', 4, 4, { midi: 69, instrument: 'dan-bau' }),
    ]
    const s = setup(events)
    s.player.start({
      events,
      bpm: 120,
      tracks: {
        melody: { volume: 0.9 },
        m2: { volume: 0.6 }, // uses ev.instrument ('sao')
        m3: { volume: 0.5, instrument: 'xylophone' }, // overrides ev.instrument
        r1: { volume: 0.8 },
        r2: { volume: 0.7 },
        r3: { volume: 0.4 },
      },
    })

    // 6 dedicated buses with independent gains
    expect(s.buses).toHaveLength(6)
    expect(s.buses.map((b) => b.gain)).toEqual([0.9, 0.6, 0.5, 0.8, 0.7, 0.4])

    // Live mute on m2 only silences m2's bus; melody, m3, and percussion keep playing
    s.player.setTrack('m2', { muted: true })
    expect(s.buses.map((b) => b.gain)).toEqual([0.9, 0, 0.5, 0.8, 0.7, 0.4])

    // Live instrument switch on m2 affects subsequent notes
    s.player.setTrack('m2', { muted: false, instrument: 'dan-bau' })
    expect(s.buses[1]?.gain).toBe(0.6)

    s.advance(2)

    const t0 = s.log[0]?.when ?? 0
    // All 6 tracks at tick 0 scheduled at the exact same audio time with zero lateness
    const beat0 = s.log.filter((l) => Math.abs(l.when - t0) < 0.001)
    expect(beat0).toHaveLength(6)
    expect(new Set(beat0.map((l) => l.track)).size).toBe(6)
    expect(beat0.filter((l) => l.kind === 'm').map((l) => l.arg)).toEqual([
      ['piano', 60],
      ['sao', 64],
      ['xylophone', 67],
    ])
    expect(beat0.filter((l) => l.kind === 'p').map((l) => l.arg)).toEqual([
      ['trong', true],
      ['thanh-phach', true],
      ['song-loan', true],
    ])

    // Second beat reflects live instrument change on m2 ('dan-bau')
    const beat1 = s.log.filter((l) => l.when > t0 + 0.1)
    expect(beat1.map((l) => l.arg)).toEqual([
      ['piano', 62],
      ['dan-bau', 65],
      ['xylophone', 69],
    ])

    s.player.stop()
    expect(s.buses.every((b) => b.disposed)).toBe(true)
  })
})
