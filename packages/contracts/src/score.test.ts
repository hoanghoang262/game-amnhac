import { describe, expect, it } from 'vitest'
import { FORMAT_KIND } from './page'
import { parseStoredScore, SCORE_FORMAT_VERSION, type Score, toStoredScore } from './score'
import { JUNK, page } from './testing'

const score = (): Score => ({
  version: 3,
  title: 'Thử',
  preset: 'lop3',
  timeSig: '2/4',
  key: 'F',
  bpm: 90,
  pickupTicks: 2,
  verses: 2,
  melody: {
    instrument: 'sao',
    bars: [
      [{ p: 69, d: 2, lyric: ['a', 'b'] }],
      [
        { p: 72, d: 4, tie: true },
        { p: 72, d: 4 },
      ],
      [{ p: null, d: 8 }],
    ],
  },
  rhythm: [{ id: 'r1', instrument: 'trong', bars: [[], [{ d: 4 }, { d: 4, rest: true }], []] }],
  transpose: 2,
  volumes: { melody: 0.5, rows: { r1: 1 } },
})

describe('parseStoredScore v3', () => {
  it('round-trips', () => {
    const r = parseStoredScore(JSON.parse(JSON.stringify(toStoredScore(score()))))
    expect(r).toEqual({ ok: true, score: score() })
    expect(SCORE_FORMAT_VERSION).toBe(3)
  })
  it('rejects junk without throwing', () => {
    for (const j of JUNK) expect(parseStoredScore(j).ok).toBe(false)
  })
  it('rejects broken shapes', () => {
    const base = toStoredScore(score())
    const bad = (f: (s: Record<string, any>) => void) => {
      const c = JSON.parse(JSON.stringify(base))
      f(c)
      return parseStoredScore(c).ok
    }
    expect(bad(() => {})).toBe(true)
    expect(
      bad((s) => {
        s.kind = 'x'
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.version = 4
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.timeSig = '5/4'
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.pickupTicks = 8
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.transpose = 7
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.verses = 4
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.bpm = 10
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.melody.bars[1][0].p = 70
      }),
    ).toBe(false) // black key
    expect(
      bad((s) => {
        s.melody.bars[1][0].p = 81
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.melody.bars[1][0].d = 5
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.melody.bars[0].push({ p: 60, d: 2 })
      }),
    ).toBe(false) // pickup overflow
    expect(
      bad((s) => {
        s.melody.bars[1].push({ p: 60, d: 4 })
      }),
    ).toBe(false) // bar overflow
    expect(
      bad((s) => {
        s.rhythm[0].bars.pop()
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.rhythm = Array.from({ length: 4 }, (_, i) => ({ ...s.rhythm[0], id: `r${i}` }))
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.melody.bars[0][0].lyric = ['a', 'b', 'c']
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.melody.bars = [[], ...Array.from({ length: 33 }, () => [])]
        s.rhythm = []
      }),
    ).toBe(false)
  })
  it('allows 32 bars plus a pickup', () => {
    const s = score()
    s.melody.bars = Array.from({ length: 33 }, () => [])
    s.rhythm = []
    s.volumes.rows = {}
    expect(parseStoredScore(toStoredScore(s)).ok).toBe(true)
  })
  it('fills missing volumes and survives deep junk', () => {
    const c = JSON.parse(JSON.stringify(toStoredScore(score())))
    delete c.volumes
    const r = parseStoredScore(c)
    expect(r.ok && r.score.volumes).toEqual({ melody: 0.8, rows: { r1: 0.8 } })
    for (const j of JUNK) {
      const d = JSON.parse(JSON.stringify(toStoredScore(score())))
      d.melody.bars = [j]
      expect(() => parseStoredScore(d)).not.toThrow()
    }
  })
})

describe('migration from v2 / v1', () => {
  it('v2: eighth ticks double, level becomes preset, bpm kept', () => {
    const r = parseStoredScore(page)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.preset).toBe('lop2')
    expect(r.score.bpm).toBe(90)
    expect(r.score.melody.bars[0]).toEqual([{ p: 60, d: 4 }])
    expect(r.score.melody.bars[3]).toEqual([{ p: null, d: 4 }])
    expect(r.score.rhythm).toEqual([])
    expect(r.score.verses).toBe(1)
    expect(r.score.pickupTicks).toBe(0)
    expect(r.score.melody.bars.length).toBe(4)
  })
  it('v1: padded to a whole row, level 1 -> lop1, missing bpm gets a default', () => {
    const r = parseStoredScore({
      kind: FORMAT_KIND,
      version: 1,
      title: 'x',
      level: 1,
      timeSig: '3/4',
      measures: [
        [
          { p: 60, d: 2 },
          { p: 62, d: 4 },
        ],
      ],
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.preset).toBe('lop1')
    expect(r.score.timeSig).toBe('3/4')
    expect(r.score.melody.bars.length).toBe(4)
    expect(r.score.melody.bars[0]).toEqual([
      { p: 60, d: 4 },
      { p: 62, d: 8 },
    ])
    expect(r.score.bpm).toBe(80)
  })
  it('refuses a v2 page with an out-of-range pitch', () => {
    expect(parseStoredScore({ ...page, measures: [[{ p: 40, d: 2 }], [], [], []] }).ok).toBe(false)
  })
})

describe('ties are dropped unless they join the very next tick, same pitch', () => {
  const run = (bars: unknown[][]) => {
    const c = JSON.parse(JSON.stringify(toStoredScore(score())))
    c.pickupTicks = 0
    c.melody.bars = bars
    c.rhythm = []
    c.volumes.rows = {}
    const r = parseStoredScore(c)
    if (!r.ok) throw new Error(r.error)
    return r.score.melody.bars
  }
  it('keeps a good tie, drops different pitch, gap and non-full bar ties', () => {
    const out = run([
      [
        { p: 60, d: 4, tie: true },
        { p: 60, d: 4, tie: true },
      ], // good, then good into next bar (full)
      [
        { p: 60, d: 4, tie: true },
        { p: 62, d: 4 },
      ], // different pitch
      [{ p: 62, d: 4, tie: true }], // bar not full: tie to next bar dropped
      [{ p: 62, d: 8 }],
    ])
    expect(out[0]?.map((n) => n.tie)).toEqual([true, true])
    expect(out[1]?.map((n) => n.tie)).toEqual([undefined, undefined])
    expect(out[2]?.[0]?.tie).toBeUndefined()
  })
})
