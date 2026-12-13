import { describe, expect, it } from 'vitest'
import { FORMAT_KIND } from './page'
import {
  defaultScoreDecor,
  MAX_DECOR_POINTS_PER_STROKE,
  MAX_DECOR_STICKERS,
  MAX_DECOR_STROKES,
  parseStoredScore,
  SCORE_FORMAT_VERSION,
  type Score,
  toStoredScore,
} from './score'
import { JUNK, page } from './testing'

const score = (): Score => ({
  version: 4,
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
  showLyrics: true,
  showNoteNames: true,
  decor: {
    theme: 'festival',
    strokes: [
      {
        id: 'st-1',
        color: '#e63946',
        width: 8,
        points: [
          [10, 20],
          [40, 55.5],
        ],
      },
    ],
    stickers: [{ id: 'sk-1', kind: 'star', x: 120, y: 80, scale: 1.25, rot: -15 }],
  },
})

describe('parseStoredScore v4', () => {
  it('round-trips', () => {
    const r = parseStoredScore(JSON.parse(JSON.stringify(toStoredScore(score()))))
    expect(r).toEqual({ ok: true, score: score() })
    expect(SCORE_FORMAT_VERSION).toBe(4)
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
        s.version = 5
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
    // v4 creative field bounds & validation
    expect(
      bad((s) => {
        s.showLyrics = 'yes'
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.showNoteNames = 1
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.theme = 'space'
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.strokes[0].color = 'url(javascript:alert(1))'
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.strokes[0].width = 0
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.strokes[0].width = 41
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.strokes[0].points = []
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.strokes[0].points = Array.from({ length: MAX_DECOR_POINTS_PER_STROKE + 1 }, () => [
          1, 1,
        ])
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.strokes.push({ ...s.decor.strokes[0] }) // duplicate id
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.strokes = Array.from({ length: MAX_DECOR_STROKES + 1 }, (_, i) => ({
          id: `s${i}`,
          color: '#ff0000',
          width: 4,
          points: [[0, 0]],
        }))
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.stickers[0].kind = 'dragon'
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.stickers[0].scale = 5
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.stickers[0].rot = 200
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.stickers.push({ ...s.decor.stickers[0] }) // duplicate id
      }),
    ).toBe(false)
    expect(
      bad((s) => {
        s.decor.stickers = Array.from({ length: MAX_DECOR_STICKERS + 1 }, (_, i) => ({
          id: `k${i}`,
          kind: 'star',
          x: 10,
          y: 10,
          scale: 1,
          rot: 0,
        }))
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
  it('fills missing volumes and optional v4 fields, and survives deep junk', () => {
    const c = JSON.parse(JSON.stringify(toStoredScore(score())))
    delete c.volumes
    delete c.showLyrics
    delete c.showNoteNames
    delete c.decor
    const r = parseStoredScore(c)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.score.volumes).toEqual({ melody: 0.8, rows: { r1: 0.8 } })
      expect(r.score.showLyrics).toBe(false)
      expect(r.score.showNoteNames).toBe(true)
      expect(r.score.decor).toEqual(defaultScoreDecor())
    }
    for (const j of JUNK) {
      const d = JSON.parse(JSON.stringify(toStoredScore(score())))
      d.melody.bars = [j]
      expect(() => parseStoredScore(d)).not.toThrow()
    }
  })
})

describe('migration from v3 / v2 / v1 to v4', () => {
  it('v3 with lyrics migrates to v4 with showLyrics=true, showNoteNames=true, default decor', () => {
    const { showLyrics: _sl, showNoteNames: _sn, decor: _d, ...v3Base } = toStoredScore(score())
    const v3 = { ...v3Base, version: 3 }
    const r = parseStoredScore(v3)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(4)
    expect(r.score.showLyrics).toBe(true)
    expect(r.score.showNoteNames).toBe(true)
    expect(r.score.decor).toEqual(defaultScoreDecor('meadow'))
    expect(r.score.melody.bars[0]?.[0]?.lyric).toEqual(['a', 'b'])
  })
  it('v3 without lyrics (or whitespace-only lyrics) migrates to v4 with showLyrics=false', () => {
    const base = score()
    base.melody.bars = [[{ p: 60, d: 2, lyric: ['   ', null] }], [{ p: 64, d: 4 }], []]
    const { showLyrics: _sl, showNoteNames: _sn, decor: _d, ...v3Base } = toStoredScore(base)
    const v3 = { ...v3Base, version: 3 }
    const r = parseStoredScore(v3)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(4)
    expect(r.score.showLyrics).toBe(false)
    expect(r.score.showNoteNames).toBe(true)
    expect(r.score.decor).toEqual(defaultScoreDecor('meadow'))
  })
  it('v2: eighth ticks double, level becomes preset, bpm kept, migrated to v4', () => {
    const r = parseStoredScore(page)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(4)
    expect(r.score.preset).toBe('lop2')
    expect(r.score.bpm).toBe(90)
    expect(r.score.melody.bars[0]).toEqual([{ p: 60, d: 4 }])
    expect(r.score.melody.bars[3]).toEqual([{ p: null, d: 4 }])
    expect(r.score.rhythm).toEqual([])
    expect(r.score.verses).toBe(1)
    expect(r.score.pickupTicks).toBe(0)
    expect(r.score.melody.bars.length).toBe(4)
    expect(r.score.showLyrics).toBe(false)
    expect(r.score.showNoteNames).toBe(true)
    expect(r.score.decor).toEqual(defaultScoreDecor('meadow'))
  })
  it('v1: padded to a whole row, level 1 -> lop1, missing bpm gets a default, migrated to v4', () => {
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
    expect(r.score.version).toBe(4)
    expect(r.score.preset).toBe('lop1')
    expect(r.score.timeSig).toBe('3/4')
    expect(r.score.melody.bars.length).toBe(4)
    expect(r.score.melody.bars[0]).toEqual([
      { p: 60, d: 4 },
      { p: 62, d: 8 },
    ])
    expect(r.score.bpm).toBe(80)
    expect(r.score.showLyrics).toBe(false)
    expect(r.score.showNoteNames).toBe(true)
    expect(r.score.decor).toEqual(defaultScoreDecor('meadow'))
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
