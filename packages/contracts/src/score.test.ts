import { describe, expect, it } from 'vitest'
import { FORMAT_KIND } from './page'
import {
  type BookPage,
  defaultScoreDecor,
  isAccidentalKind,
  isColumnGrid,
  isDraftSurface,
  isWrittenPitch,
  MAX_BOOK_PAGES,
  MAX_BOOK_POINTS_PER_STROKE,
  MAX_BOOK_POINTS_TOTAL,
  MAX_BOOK_SHAPES_PER_PAGE,
  MAX_BOOK_STICKERS_PER_PAGE,
  MAX_BOOK_STROKES_PER_PAGE,
  MAX_DECOR_POINTS_PER_STROKE,
  MAX_DECOR_STICKERS,
  MAX_DECOR_STROKES,
  MAX_EXTRA_MELODIES,
  MAX_PITCH,
  MAX_WRITTEN_PITCH,
  MIN_PITCH,
  MIN_WRITTEN_PITCH,
  parseStoredScore,
  SCORE_FORMAT_VERSION,
  type Score,
  toStoredScore,
} from './score'
import { JUNK, page } from './testing'

const score = (): Score => ({
  version: 6,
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
  extraMelodies: [],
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
  bookPages: [],
})

describe('parseStoredScore v5', () => {
  it('round-trips', () => {
    const r = parseStoredScore(JSON.parse(JSON.stringify(toStoredScore(score()))))
    expect(r).toEqual({ ok: true, score: score() })
    expect(SCORE_FORMAT_VERSION).toBe(6)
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
        s.version = 7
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
        s.melody.bars[1][0].p = 86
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

describe('migration from v4 / v3 / v2 / v1 to v5', () => {
  it('v4 migrates to latest version keeping decor intact and defaulting bookPages to []', () => {
    const { bookPages: _bp, ...v4Base } = toStoredScore(score())
    const v4 = { ...v4Base, version: 4 }
    const r = parseStoredScore(v4)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(SCORE_FORMAT_VERSION)
    expect(r.score.decor).toEqual(score().decor)
    expect(r.score.bookPages).toEqual([])
  })
  it('refuses newer version with newer-version message', () => {
    const newer = { ...toStoredScore(score()), version: SCORE_FORMAT_VERSION + 1 }
    const r = parseStoredScore(newer)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('phiên bản mới hơn')
  })
  it('v3 with lyrics migrates to latest version with showLyrics=true, showNoteNames=true, default decor, bookPages=[]', () => {
    const {
      showLyrics: _sl,
      showNoteNames: _sn,
      decor: _d,
      bookPages: _bp,
      ...v3Base
    } = toStoredScore(score())
    const v3 = { ...v3Base, version: 3 }
    const r = parseStoredScore(v3)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(SCORE_FORMAT_VERSION)
    expect(r.score.showLyrics).toBe(true)
    expect(r.score.showNoteNames).toBe(true)
    expect(r.score.decor).toEqual(defaultScoreDecor('meadow'))
    expect(r.score.bookPages).toEqual([])
    expect(r.score.melody.bars[0]?.[0]?.lyric).toEqual(['a', 'b'])
    expect(r.score.extraMelodies).toEqual([])
  })
  it('v3 without lyrics (or whitespace-only lyrics) migrates to v5 with showLyrics=false', () => {
    const base = score()
    base.melody.bars = [[{ p: 60, d: 2, lyric: ['   ', null] }], [{ p: 64, d: 4 }], []]
    const {
      showLyrics: _sl,
      showNoteNames: _sn,
      decor: _d,
      bookPages: _bp,
      ...v3Base
    } = toStoredScore(base)
    const v3 = { ...v3Base, version: 3 }
    const r = parseStoredScore(v3)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(SCORE_FORMAT_VERSION)
    expect(r.score.showLyrics).toBe(false)
    expect(r.score.showNoteNames).toBe(true)
    expect(r.score.decor).toEqual(defaultScoreDecor('meadow'))
    expect(r.score.bookPages).toEqual([])
  })
  it('v3 with pure solfège verse-0 lyrics migrates to v5 with showLyrics=false and preserves lyric data', () => {
    const base = score()
    base.verses = 1
    base.pickupTicks = 0
    base.melody.bars = [
      [
        { p: 64, d: 4, lyric: ['Mi'] },
        { p: 62, d: 4, lyric: ['Rê'] },
      ],
      [
        { p: 60, d: 4, lyric: ['Đô'] },
        { p: 65, d: 2, lyric: ['Pha'] },
        { p: 65, d: 2, lyric: ['Fa'] },
      ],
      [
        { p: 67, d: 2, lyric: ['Son'] },
        { p: 69, d: 2, lyric: ['La'] },
        { p: 71, d: 4, lyric: ['Si'] },
      ],
    ]
    const {
      showLyrics: _sl,
      showNoteNames: _sn,
      decor: _d,
      bookPages: _bp,
      ...v3Base
    } = toStoredScore(base)
    const v3 = { ...v3Base, version: 3 }
    const r = parseStoredScore(v3)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(SCORE_FORMAT_VERSION)
    expect(r.score.showLyrics).toBe(false)
    expect(r.score.showNoteNames).toBe(true)
    expect(r.score.melody.bars[0]?.[0]?.lyric).toEqual(['Mi'])
    expect(r.score.melody.bars[1]?.[0]?.lyric).toEqual(['Đô'])
  })
  it('v3 with mixed solfège and real sung words migrates to v5 with showLyrics=true', () => {
    const base = score()
    base.verses = 1
    base.pickupTicks = 0
    base.melody.bars = [
      [
        { p: 60, d: 4, lyric: ['Đô'] },
        { p: 64, d: 4, lyric: ['sáng'] },
      ],
      [],
      [],
    ]
    const {
      showLyrics: _sl,
      showNoteNames: _sn,
      decor: _d,
      bookPages: _bp,
      ...v3Base
    } = toStoredScore(base)
    const v3 = { ...v3Base, version: 3 }
    const r = parseStoredScore(v3)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.showLyrics).toBe(true)
  })
  it('v2: eighth ticks double, level becomes preset, bpm kept, migrated to latest version', () => {
    const r = parseStoredScore(page)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.score.version).toBe(SCORE_FORMAT_VERSION)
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
    expect(r.score.bookPages).toEqual([])
    expect(r.score.extraMelodies).toEqual([])
  })
  it('v1: padded to a whole row, level 1 -> lop1, missing bpm gets a default, migrated to v5', () => {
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
    expect(r.score.version).toBe(SCORE_FORMAT_VERSION)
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
    expect(r.score.bookPages).toEqual([])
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

describe('extraMelodies validation and round-trip', () => {
  it('round-trips up to MAX_EXTRA_MELODIES tracks with volumes, ties and notes', () => {
    expect(MAX_EXTRA_MELODIES).toBe(2)
    const s = score()
    s.extraMelodies = [
      {
        id: 'm2',
        instrument: 'piano',
        bars: [
          [{ p: 60, d: 2 }],
          [
            { p: 64, d: 4, tie: true },
            { p: 64, d: 4 },
          ],
          [{ p: 67, d: 8 }],
        ],
      },
      {
        id: 'm3',
        instrument: 'xylophone',
        bars: [[], [{ p: 60, d: 8 }], []],
      },
    ]
    s.volumes.rows = { ...s.volumes.rows, m2: 0.65, m3: 0.9 }
    const r = parseStoredScore(JSON.parse(JSON.stringify(toStoredScore(s))))
    expect(r).toEqual({ ok: true, score: s })
  })

  it('defaults missing extraMelodies on v4 to [] and clamps track volumes to 0..1', () => {
    const raw = JSON.parse(JSON.stringify(toStoredScore(score())))
    delete raw.extraMelodies
    const r = parseStoredScore(raw)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.score.extraMelodies).toEqual([])

    const withExtra = JSON.parse(JSON.stringify(toStoredScore(score())))
    withExtra.extraMelodies = [{ id: 'm2', instrument: 'dan-bau', bars: [[], [], []] }]
    withExtra.volumes.rows.m2 = 2.5
    const r2 = parseStoredScore(withExtra)
    expect(r2.ok).toBe(true)
    if (r2.ok) expect(r2.score.volumes.rows.m2).toBe(1)

    delete withExtra.volumes.rows.m2
    const r3 = parseStoredScore(withExtra)
    expect(r3.ok).toBe(true)
    if (r3.ok) expect(r3.score.volumes.rows.m2).toBe(0.8)
  })

  it('rejects invalid extraMelodies shapes, limits, instruments, bar counts, collisions and notes', () => {
    const valid = () => {
      const s = score()
      s.extraMelodies = [{ id: 'm2', instrument: 'piano', bars: [[], [{ p: 60, d: 4 }], []] }]
      s.volumes.rows.m2 = 0.7
      return JSON.parse(JSON.stringify(toStoredScore(s)))
    }
    const check = (mutate: (raw: Record<string, any>) => void) => {
      const c = valid()
      mutate(c)
      return parseStoredScore(c).ok
    }
    expect(check(() => {})).toBe(true)
    expect(
      check((c) => {
        c.extraMelodies = 'bad'
      }),
    ).toBe(false)
    expect(
      check((c) => {
        c.extraMelodies = [
          { id: 'm2', instrument: 'piano', bars: [[], [], []] },
          { id: 'm3', instrument: 'sao', bars: [[], [], []] },
          { id: 'm4', instrument: 'xylophone', bars: [[], [], []] },
        ]
      }),
    ).toBe(false) // exceeds MAX_EXTRA_MELODIES
    expect(
      check((c) => {
        c.extraMelodies[0].id = 'melody'
      }),
    ).toBe(false) // reserved id
    expect(
      check((c) => {
        c.extraMelodies[0].id = 'r1'
      }),
    ).toBe(false) // collides with rhythm row id
    expect(
      check((c) => {
        c.extraMelodies.push({ id: 'm2', instrument: 'sao', bars: [[], [], []] })
      }),
    ).toBe(false) // duplicate id
    expect(
      check((c) => {
        c.extraMelodies[0].instrument = 'guitar'
      }),
    ).toBe(false) // invalid instrument
    expect(
      check((c) => {
        c.extraMelodies[0].bars.pop()
      }),
    ).toBe(false) // wrong bar count
    expect(
      check((c) => {
        c.extraMelodies[0].bars[1].push({ p: 70, d: 4 })
      }),
    ).toBe(false) // black key pitch
    expect(
      check((c) => {
        c.extraMelodies[0].bars[1].push({ p: 60, d: 8 })
      }),
    ).toBe(false) // bar overflow
  })

  it('drops broken ties on extraMelodies tracks', () => {
    const raw = JSON.parse(JSON.stringify(toStoredScore(score())))
    raw.extraMelodies = [
      {
        id: 'm2',
        instrument: 'sao',
        bars: [
          [],
          [
            { p: 64, d: 4, tie: true },
            { p: 67, d: 4 },
          ],
          [],
        ],
      },
    ]
    const r = parseStoredScore(raw)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.score.extraMelodies[0]?.bars[1]?.[0]?.tie).toBeUndefined()
  })
})

describe('V9 contracts: M1 parse-safety, M2 pitch constants, M3 bookPages quota, M9 DraftSurface, sound-aware ties', () => {
  it('M2: keeps MIN_PITCH=57 / MAX_PITCH=79 unchanged and widens written pitches to 48..84', () => {
    expect(MIN_PITCH).toBe(57)
    expect(MAX_PITCH).toBe(79)
    expect(MIN_WRITTEN_PITCH).toBe(48)
    expect(MAX_WRITTEN_PITCH).toBe(84)
    expect(isWrittenPitch(48)).toBe(true)
    expect(isWrittenPitch(84)).toBe(true)
    expect(isWrittenPitch(47)).toBe(false)
    expect(isWrittenPitch(85)).toBe(false)
    expect(isWrittenPitch(49)).toBe(false) // C#3 black key
    expect(isAccidentalKind('sharp')).toBe(true)
    expect(isAccidentalKind('flat')).toBe(true)
    expect(isAccidentalKind('natural')).toBe(true)
    expect(isAccidentalKind('double')).toBe(false)
    expect(isColumnGrid(3)).toBe(true)
    expect(isColumnGrid(4)).toBe(true)
    expect(isColumnGrid(2)).toBe(false)
    expect(isDraftSurface('piano')).toBe(true)
    expect(isDraftSurface('percussion')).toBe(true)
    expect(isDraftSurface('drums')).toBe(false)
  })

  it('M1: parseStoredScore NEVER rejects stored songs on key/accidental sounding-range combinations', () => {
    const base = score()
    base.pickupTicks = 0
    base.rhythm = []
    base.volumes.rows = {}

    // { key: 'D', p: 84 } sounds 85 (C#6) in D major -> MUST parse OK!
    const dMajorHighC = {
      ...toStoredScore(base),
      key: 'D',
      melody: { instrument: 'piano', bars: [[{ p: 84, d: 4 }]] },
    }
    const r1 = parseStoredScore(dMajorHighC)
    expect(r1.ok).toBe(true)
    if (r1.ok) expect(r1.score.melody.bars[0]?.[0]).toEqual({ p: 84, d: 4 })

    // { p: 84, acc: 'sharp' } and { p: 48, acc: 'flat' } on disk -> MUST parse OK!
    const sharpHighAndFlatLow = {
      ...toStoredScore(base),
      key: 'C',
      melody: {
        instrument: 'piano',
        bars: [
          [
            { p: 84, d: 4, acc: 'sharp' },
            { p: 48, d: 4, acc: 'flat' },
          ],
        ],
      },
    }
    const r2 = parseStoredScore(sharpHighAndFlatLow)
    expect(r2.ok).toBe(true)
    if (r2.ok) {
      expect(r2.score.melody.bars[0]).toEqual([
        { p: 84, d: 4, acc: 'sharp' },
        { p: 48, d: 4, acc: 'flat' },
      ])
    }
  })

  it('rests reject tie while silently stripping acc and lyric (W1-F1 backward load safety)', () => {
    const mk = (note: Record<string, unknown>, version = 5) => {
      const c = JSON.parse(JSON.stringify(toStoredScore(score())))
      c.version = version
      c.pickupTicks = 0
      c.rhythm = []
      c.volumes.rows = {}
      c.melody.bars = [[note]]
      if (version < 5) delete c.bookPages
      return parseStoredScore(c)
    }
    expect(mk({ p: null, d: 4 }).ok).toBe(true)
    expect(mk({ p: null, d: 4, tie: true }).ok).toBe(false)

    const withAcc = mk({ p: null, d: 4, acc: 'sharp' })
    expect(withAcc.ok).toBe(true)
    if (withAcc.ok) expect(withAcc.score.melody.bars[0]).toEqual([{ p: null, d: 4 }])

    const withLyric = mk({ p: null, d: 4, lyric: ['la'] })
    expect(withLyric.ok).toBe(true)
    if (withLyric.ok) expect(withLyric.score.melody.bars[0]).toEqual([{ p: null, d: 4 }])

    // v4 stored file with a rest carrying a lyric still loads cleanly without vanishing from Thư viện
    const v4RestLyric = mk({ p: null, d: 4, lyric: ['la'] }, 4)
    expect(v4RestLyric.ok).toBe(true)
    if (v4RestLyric.ok) {
      expect(v4RestLyric.score.version).toBe(SCORE_FORMAT_VERSION)
      expect(v4RestLyric.score.melody.bars[0]).toEqual([{ p: null, d: 4 }])
    }
  })

  it('dropBrokenTies compares sounding pitch in key', () => {
    const run = (key: 'C' | 'G', bars: unknown[][]) => {
      const c = JSON.parse(JSON.stringify(toStoredScore(score())))
      c.key = key
      c.pickupTicks = 0
      c.rhythm = []
      c.volumes.rows = {}
      c.melody.bars = bars
      const r = parseStoredScore(c)
      if (!r.ok) throw new Error(r.error)
      return r.score.melody.bars
    }
    // C major: F#~ F# kept; F#~ F dropped
    const cBars = run('C', [
      [
        { p: 65, d: 4, acc: 'sharp', tie: true },
        { p: 65, d: 4, acc: 'sharp', tie: true },
      ],
      [{ p: 65, d: 8 }],
    ])
    expect(cBars[0]?.[0]?.tie).toBe(true)
    expect(cBars[0]?.[1]?.tie).toBeUndefined()

    // G major: F (key sharp = 66) tied to explicit F# (66) kept; tied to F♮ (65) dropped
    const gBars = run('G', [
      [
        { p: 65, d: 4, tie: true },
        { p: 65, d: 4, acc: 'sharp', tie: true },
      ],
      [{ p: 65, d: 8, acc: 'natural' }],
    ])
    expect(gBars[0]?.[0]?.tie).toBe(true)
    expect(gBars[0]?.[1]?.tie).toBeUndefined()
  })

  it('round-trips columnGrid and bookPages, rounds integer coords, and enforces M3 quota caps', () => {
    const s = score()
    s.columnGrid = 3
    s.bookPages = [
      {
        id: 'art-1',
        kind: 'art',
        title: 'Bức tranh hoa',
        backdrop: 'floral-frame',
        strokes: [
          {
            id: 'bs-1',
            brush: 'watercolor',
            color: '#e63946',
            width: 12,
            points: [
              [10, 20],
              [150, 320],
            ],
          },
        ],
        shapes: [
          {
            id: 'sh-1',
            kind: 'star',
            x1: 100,
            y1: 120,
            x2: 240,
            y2: 260,
            color: '#f59e0b',
            fill: '#fde68a',
            width: 4,
          },
        ],
        stickers: [
          {
            id: 'bk-1',
            kind: 'butterfly',
            x: 500,
            y: 300,
            scale: 1.5,
            rot: -20,
            flipX: true,
          },
        ],
      },
    ]
    const parsed = parseStoredScore(JSON.parse(JSON.stringify(toStoredScore(s))))
    expect(parsed).toEqual({ ok: true, score: s })

    // Invalid columnGrid rejected
    const badGrid = { ...toStoredScore(s), columnGrid: 5 }
    expect(parseStoredScore(badGrid).ok).toBe(false)

    // Exceeding MAX_BOOK_PAGES rejected
    const tooManyPages = {
      ...toStoredScore(s),
      bookPages: Array.from({ length: MAX_BOOK_PAGES + 1 }, (_, i) => ({
        id: `p-${i}`,
        kind: 'art',
        title: `T${i}`,
        backdrop: 'cream',
        strokes: [],
        shapes: [],
        stickers: [],
      })),
    }
    expect(parseStoredScore(tooManyPages).ok).toBe(false)

    // Exceeding MAX_BOOK_POINTS_TOTAL across multiple pages rejected
    const perStroke = MAX_BOOK_POINTS_PER_STROKE
    const strokesNeeded = Math.floor(MAX_BOOK_POINTS_TOTAL / perStroke) + 1
    const overflowPages: BookPage[] = [
      {
        id: 'p-big',
        kind: 'art',
        title: 'Big',
        backdrop: 'cream',
        strokes: Array.from({ length: strokesNeeded }, (_, i) => ({
          id: `s-${i}`,
          brush: 'pen',
          color: '#112233',
          width: 4,
          points: Array.from({ length: perStroke }, (_, j) => [j, j % 700] as [number, number]),
        })),
        shapes: [],
        stickers: [],
      },
    ]
    expect(parseStoredScore({ ...toStoredScore(s), bookPages: overflowPages }).ok).toBe(false)
  })

  it('M3: worst-case full book with integer coords serializes to <= 650 KB', () => {
    const s = score()
    const ptsPerPage = Math.floor(MAX_BOOK_POINTS_TOTAL / MAX_BOOK_PAGES)
    const strokesPerPage = Math.min(MAX_BOOK_STROKES_PER_PAGE, 100)
    const ptsPerStroke = Math.floor(ptsPerPage / strokesPerPage)
    s.bookPages = Array.from({ length: MAX_BOOK_PAGES }, (_, pi) => ({
      id: `art-page-${pi + 1}`,
      kind: 'art',
      title: `Trang vẽ sáng tạo số ${pi + 1}`.slice(0, 40),
      backdrop: 'floral-frame',
      strokes: Array.from({ length: strokesPerPage }, (_, si) => ({
        id: `st-${si}`,
        brush: 'watercolor',
        color: '#2d6a4f',
        width: 14,
        points: Array.from(
          { length: ptsPerStroke },
          (_, k) => [100 + ((k * 7) % 1000), 100 + ((k * 5) % 600)] as [number, number],
        ),
      })),
      shapes: Array.from({ length: MAX_BOOK_SHAPES_PER_PAGE }, (_, hi) => ({
        id: `sh-${hi}`,
        kind: 'star',
        x1: 120,
        y1: 140,
        x2: 480,
        y2: 520,
        color: '#b45309',
        fill: '#fef3c7',
        width: 6,
      })),
      stickers: Array.from({ length: MAX_BOOK_STICKERS_PER_PAGE }, (_, ki) => ({
        id: `sk-${ki}`,
        kind: 'butterfly',
        x: 640,
        y: 380,
        scale: 1.25,
        rot: -45,
        flipX: true,
      })),
    }))
    const stored = toStoredScore(s)
    const serialized = JSON.stringify(stored)
    expect(parseStoredScore(JSON.parse(serialized)).ok).toBe(true)
    expect(serialized.length).toBeLessThanOrEqual(650 * 1024)
  })

  it('migrates v5 scores to v6 and validates lineBars, lineInstruments, hand signs & musicPages', () => {
    const v5Raw = { ...toStoredScore(score()), version: 5 }
    const migrated = parseStoredScore(v5Raw)
    expect(migrated.ok).toBe(true)
    if (migrated.ok) {
      expect(migrated.score.version).toBe(6)
    }

    // Score() has pickupTicks=2 + 2 normal bars (barTotal=3 -> normalBars=2)
    const v6WithLines = {
      ...toStoredScore(score()),
      showHandSigns: true,
      showPercIcons: true,
      hideMelodyBadge: true,
      lineBars: [1, 1],
      lineInstruments: [null, 'xylophone'],
      bookPages: [
        {
          id: 'art-1',
          kind: 'art',
          title: 'Tranh 1',
          backdrop: 'cream',
          strokes: [],
          shapes: [],
          stickers: [{ id: 'hs-1', kind: 'hand-son', x: 300, y: 260, scale: 1, rot: 0 }],
        },
      ],
      musicPages: [
        {
          id: 'music-1',
          title: 'Trang nhạc 1',
          timeSig: '2/4',
          key: 'F',
          bpm: 90,
          pickupTicks: 2,
          verses: 2,
          melody: score().melody,
          extraMelodies: [],
          rhythm: score().rhythm,
          transpose: 2,
          volumes: score().volumes,
          showLyrics: true,
          showNoteNames: true,
          showHandSigns: true,
          lineBars: [1, 1],
          lineInstruments: [null, 'xylophone'],
        },
        {
          id: 'music-2',
          title: 'Trang nhạc 2',
          timeSig: '3/4',
          key: 'C',
          bpm: 100,
          pickupTicks: 0,
          verses: 1,
          melody: { instrument: 'piano', bars: [[], [], [], []] },
          extraMelodies: [],
          rhythm: [],
          transpose: 0,
          volumes: { melody: 0.8, rows: {} },
          showLyrics: false,
          showNoteNames: true,
        },
      ],
      activeMusicPageId: 'music-1',
    }
    const parsed = parseStoredScore(v6WithLines)
    expect(parsed.ok).toBe(true)

    // Invalid lineBars sum rejected
    expect(parseStoredScore({ ...v6WithLines, lineBars: [3] }).ok).toBe(false)
    // Invalid lineInstruments entry rejected
    expect(parseStoredScore({ ...v6WithLines, lineInstruments: ['trumpet'] }).ok).toBe(false)
    // Colliding musicPage & art bookPage IDs rejected
    expect(
      parseStoredScore({
        ...v6WithLines,
        musicPages: [{ ...v6WithLines.musicPages[0], id: 'art-1' }],
        activeMusicPageId: 'art-1',
      }).ok,
    ).toBe(false)
  })
})
