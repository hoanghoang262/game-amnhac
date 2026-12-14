import { readFileSync } from 'node:fs'
import { parseStoredScore, SCORE_FORMAT_VERSION, type Score } from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import {
  FLOOR_TOLERANCE,
  fitScore,
  fitScrollableScore,
  G,
  METRICS,
  MIN_GAP_PX,
  MIN_LYRIC_PX,
} from './fit'

const load = (raw: unknown): Score => {
  const r = parseStoredScore(raw)
  if (!r.ok) throw new Error(r.error)
  return r.score
}
const demo = JSON.parse(
  readFileSync(new URL('../../../tests/e2e/fixtures/demo-song.json', import.meta.url), 'utf8'),
)
/** 16 bars of 2/4, 2 verses, 2 rhythm rows. */
const DEMO = load(demo)
/** 30 bars of 4/4, one verse, eighths and quarters, no rhythm rows. */
const LONG = load({
  ...demo,
  title: 'Bài dài',
  timeSig: '4/4',
  verses: 1,
  rhythm: [],
  melody: {
    ...demo.melody,
    bars: Array.from({ length: 30 }, (_, b) =>
      b % 2
        ? [60, 62, 64, 65].map((p) => ({ p, d: 4, lyric: ['la'] }))
        : [60, 62, 64, 65, 67, 65, 64, 62].map((p) => ({ p, d: 2, lyric: ['hát'] })),
    ),
  },
})

// the stage of the classroom screen (score area minus gutters and paper padding)
const stage = (vw: number, vh: number) => ({ w: vw - 156, h: vh - 317, vh })

const lyricPx = (s: number) => s * (METRICS.lyricFontPx as number)

describe('fitScore: legibility wins over density', () => {
  for (const [vw, vh] of [
    [1280, 720],
    [1920, 1080],
    [1024, 768],
  ] as const) {
    it(`${vw}x${vh}: lyrics >= ${MIN_LYRIC_PX}px and gap >= ${MIN_GAP_PX}px (x height/720)`, () => {
      const { w, h } = stage(vw, vh)
      const unit = (vh / 720) * (1 - FLOOR_TOLERANCE)
      for (const score of [DEMO, LONG]) {
        const f = fitScore(score, w, h, vh)
        expect(lyricPx(f.s)).toBeGreaterThanOrEqual(MIN_LYRIC_PX * unit - 1e-9)
        expect(f.s * G).toBeGreaterThanOrEqual(MIN_GAP_PX * unit - 1e-9)
        expect(f.pageH * f.s).toBeLessThanOrEqual(h + 0.5)
      }
    })
  }

  it('two verses and two rhythm rows: one system per page at 1280x720', () => {
    const { w, h, vh } = stage(1280, 720)
    expect(fitScore(DEMO, w, h, vh).perPage).toBe(1)
  })

  it('a plain one-verse song keeps two systems per page when they fit at the floor', () => {
    const { w, h, vh } = stage(1280, 720)
    const f = fitScore(LONG, w, h, vh)
    expect(f.perPage).toBe(2)
    expect(f.layout.pages.length).toBeGreaterThan(1)
  })

  it('"Nốt to" always shows one system per page', () => {
    const { w, h, vh } = stage(1280, 720)
    expect(fitScore(LONG, w, h, vh, true).perPage).toBe(1)
  })

  it('multi-instrument ensemble never clips vertically in Stage/TV paginated mode', () => {
    const ensemble = load({
      ...demo,
      version: SCORE_FORMAT_VERSION,
      showLyrics: false,
      extraMelodies: [
        {
          id: 'm1',
          instrument: 'sao',
          bars: demo.melody.bars,
        },
      ],
      rhythm: [demo.rhythm[0]],
    })
    const f = fitScore(ensemble, 1280, 560, 768)
    expect(f.pageH * f.s).toBeLessThanOrEqual(560 + 0.5)
    expect(f.pageW * f.s).toBeLessThanOrEqual(1280 + 0.5)
  })
})

describe('fitScrollableScore: V9 Master Column Grid, overflow guard & C3 pitch-extent padding', () => {
  it('wraps 5-bar and 6-bar scores on the Master 4-Column Grid with 0.00px aligned vertical barlines', () => {
    for (const count of [5, 6] as const) {
      const s = load({
        ...demo,
        version: SCORE_FORMAT_VERSION,
        showLyrics: false,
        rhythm: [],
        melody: {
          ...demo.melody,
          bars: Array.from({ length: count }, () => []),
        },
      })
      const f = fitScrollableScore(s, 960, 'medium')
      expect(f.layout.systems.length).toBe(2)
      expect(f.layout.systems[0]?.bars.length).toBe(4)
      expect(f.layout.systems[1]?.bars.length).toBe(count - 4)
      const bar0 = f.layout.bars[0]
      const bar4 = f.layout.bars[4]
      expect(bar0).toBeDefined()
      expect(bar4).toBeDefined()
      if (bar0 && bar4) {
        expect(Math.abs(bar4.x - bar0.x)).toBe(0)
        expect(Math.abs(bar4.width - bar0.width)).toBeLessThanOrEqual(1e-6)
      }
    }
  })

  it('respects 3-column grid density with exact vertical barline alignment', () => {
    const s = load({
      ...demo,
      version: SCORE_FORMAT_VERSION,
      columnGrid: 3,
      showLyrics: false,
      rhythm: [],
      melody: {
        ...demo.melody,
        bars: Array.from({ length: 6 }, () => [
          { p: 60, d: 4 },
          { p: 64, d: 4 },
        ]),
      },
    })
    const f = fitScrollableScore(s, 960, 'medium')
    expect(f.layout.systems.length).toBe(2)
    expect(f.layout.systems[0]?.bars.length).toBe(3)
    expect(f.layout.systems[1]?.bars.length).toBe(3)
    expect(Math.abs((f.layout.bars[3]?.x ?? 0) - (f.layout.bars[0]?.x ?? 1))).toBe(0)
  })

  it('scales down dense-bar rows so the SVG never overflows horizontally (A4)', () => {
    const dense = load({
      ...demo,
      version: SCORE_FORMAT_VERSION,
      timeSig: '4/4',
      verses: 1,
      showLyrics: true,
      rhythm: [],
      melody: {
        ...demo.melody,
        bars: Array.from({ length: 4 }, () =>
          Array.from({ length: 16 }, (_, i) => ({
            p: 60 + (i % 2 === 0 ? 0 : 2),
            d: 1,
            acc: i % 2 === 0 ? ('sharp' as const) : ('natural' as const),
            lyric: ['nghiêng'],
          })),
        ),
      },
    })
    const f = fitScrollableScore(dense, 720, 'medium')
    expect(f.pageW * f.s).toBeLessThanOrEqual(720 + 0.5)
  })

  it('keeps C3 (p=48) + showNoteNames lowest ink above solfegeY and solfegeY above lyric lane 1 (#153)', () => {
    const lowSong = load({
      ...demo,
      version: SCORE_FORMAT_VERSION,
      verses: 2,
      showLyrics: true,
      showNoteNames: true,
      rhythm: [{ ...demo.rhythm[0], bars: demo.rhythm[0].bars.slice(0, 4) }],
      melody: {
        ...demo.melody,
        bars: [
          [
            { p: 48, d: 4, lyric: ['Đô', 'một'] },
            { p: 60, d: 4, lyric: ['cao', 'hai'] },
          ],
          [{ p: 50, d: 8, lyric: ['Rê', 'ba'] }],
          [],
          [],
        ],
      },
    })
    const f = fitScrollableScore(lowSong, 1040, 'medium')
    const sys = f.layout.systems[0]
    expect(sys).toBeDefined()
    if (!sys) return
    const c3 = sys.notes.find((n) => n.p === 48)
    expect(c3).toBeDefined()
    if (!c3) return
    const lowestInk = Math.max(c3.y + f.layout.metrics.headRy, ...(c3.ledgers ?? []))
    expect(sys.staff.solfegeY).toBeGreaterThan(lowestInk)
    const lane0 = sys.lyricLanes[0]
    expect(lane0).toBeDefined()
    if (lane0) {
      expect(lane0.y - f.layout.metrics.lyricLaneH / 2).toBeGreaterThan(sys.staff.solfegeY)
    }
  })

  it('keeps 8+ bar songs neatly grouped into 4-bar phrases', () => {
    const f = fitScrollableScore(DEMO, 1040, 'medium')
    expect(f.layout.barsPerSystem).toBe(4)
    expect(f.layout.systems.length).toBe(4)
  })
})
