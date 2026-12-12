import { describe, expect, it } from 'vitest'
import { makeNote } from './note'
import { createPiece, insertNote } from './piece'
import {
  FORMAT_VERSION,
  type NotebookPage,
  parsePage,
  parsePageJson,
  serializePage,
} from './serialize'

function samplePage(): NotebookPage {
  let piece = createPiece('3/4', 4)
  for (const [m, i, midi, t] of [
    [0, 0, 60, 4],
    [0, 1, 62, 2],
    [1, 0, null, 2],
    [1, 1, 79, 1],
  ] as const) {
    const r = insertNote(piece, m, i, makeNote(midi, t))
    if (!r.ok) throw new Error('setup')
    piece = r.piece
  }
  return { title: 'Bài thử', level: 3, bpm: 90, piece }
}

const strip = (p: NotebookPage) => p.piece.measures.map((m) => m.map((n) => [n.midi, n.ticks]))

describe('serialization', () => {
  it('round-trips and writes a version', () => {
    const page = samplePage()
    const text = serializePage(page)
    expect(JSON.parse(text).version).toBe(FORMAT_VERSION)
    const back = parsePageJson(text)
    expect(back.ok).toBe(true)
    if (!back.ok) return
    expect(back.page.title).toBe('Bài thử')
    expect(back.page.level).toBe(3)
    expect(back.page.bpm).toBe(90)
    expect(back.page.piece.timeSig).toBe('3/4')
    expect(strip(back.page)).toEqual(strip(page))
  })
  it('regenerates unique ids', () => {
    const back = parsePageJson(serializePage(samplePage()))
    if (!back.ok) throw new Error('x')
    const ids = back.page.piece.measures.flat().map((n) => n.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('rejects broken input without throwing', () => {
    expect(parsePageJson('not json').ok).toBe(false)
    expect(parsePage(null).ok).toBe(false)
    expect(parsePage([]).ok).toBe(false)
    expect(parsePage({}).ok).toBe(false)
  })
  const good = () => JSON.parse(serializePage(samplePage()))
  it.each([
    [
      'wrong kind',
      (d: any) => {
        d.kind = 'x'
      },
    ],
    [
      'no version',
      (d: any) => {
        delete d.version
      },
    ],
    [
      'future version',
      (d: any) => {
        d.version = 99
      },
    ],
    [
      'bad level',
      (d: any) => {
        d.level = 4
      },
    ],
    [
      'bad time signature',
      (d: any) => {
        d.timeSig = '4/4'
      },
    ],
    [
      '3/4 at level 2',
      (d: any) => {
        d.level = 2
      },
    ],
    [
      'no measures',
      (d: any) => {
        d.measures = []
      },
    ],
    [
      'too many measures',
      (d: any) => {
        d.measures = Array.from({ length: 9 }, () => [])
      },
    ],
    [
      'bad ticks',
      (d: any) => {
        d.measures[0][0].d = 3
      },
    ],
    [
      'bad pitch',
      (d: any) => {
        d.measures[0][0].p = 200
      },
    ],
    [
      'fraction pitch',
      (d: any) => {
        d.measures[0][0].p = 60.5
      },
    ],
    [
      'overflow',
      (d: any) => {
        d.measures[0].push({ p: 60, d: 4 })
      },
    ],
    [
      'note not object',
      (d: any) => {
        d.measures[0][0] = 5
      },
    ],
  ])('rejects %s', (_name, mutate) => {
    const d = good()
    mutate(d)
    expect(parsePage(d).ok).toBe(false)
  })
  it('clamps tempo and defaults a bad title', () => {
    const d = good()
    d.bpm = 1000
    d.title = 42
    const r = parsePage(d)
    expect(r.ok && r.page.bpm).toBe(120)
    expect(r.ok && r.page.title).toBe('Trang không tên')
  })
  describe('level rules', () => {
    const page = (
      level: number,
      measures: { p: number | null; d: number }[][],
      timeSig = '2/4',
    ) => ({
      kind: 'vo-nhac-sang-tao',
      version: 1,
      title: 't',
      level,
      bpm: 80,
      timeSig,
      measures,
    })
    const empty = (n: number) => Array.from({ length: n }, () => [])
    const ok = (level: number, first: { p: number | null; d: number }[]) =>
      parsePage(page(level, [first, ...empty(level === 1 ? 7 : 3)])).ok

    it('limits pitches to the level range and to natural notes', () => {
      expect(ok(2, [{ p: 72, d: 2 }])).toBe(true)
      expect(ok(2, [{ p: 74, d: 2 }])).toBe(false)
      expect(ok(2, [{ p: 59, d: 2 }])).toBe(false)
      expect(ok(2, [{ p: 61, d: 2 }])).toBe(false)
      expect(ok(3, [{ p: 79, d: 2 }])).toBe(true)
      expect(ok(3, [{ p: 80, d: 2 }])).toBe(false)
      expect(ok(3, [{ p: 66, d: 2 }])).toBe(false)
    })
    it('allows only the durations of the level palette', () => {
      expect(ok(2, [{ p: 60, d: 1 }])).toBe(false) // no eighths in Lớp 2
      expect(ok(2, [{ p: 60, d: 4 }])).toBe(true)
      expect(ok(3, [{ p: 60, d: 1 }])).toBe(true)
      expect(ok(3, [{ p: null, d: 2 }])).toBe(true)
      expect(ok(3, [{ p: null, d: 4 }])).toBe(false) // only quarter rests
      expect(ok(3, [{ p: null, d: 1 }])).toBe(false)
    })
    it('Lớp 1 is a bead row: quarter slots, 2 per measure', () => {
      const two = [
        { p: 60, d: 2 },
        { p: null, d: 2 },
      ]
      expect(ok(1, two)).toBe(true)
      expect(ok(1, [])).toBe(true)
      expect(ok(1, [{ p: 60, d: 2 }])).toBe(false)
      expect(ok(1, [{ p: 60, d: 4 }])).toBe(false)
      expect(
        ok(1, [
          { p: 60, d: 1 },
          { p: 62, d: 1 },
        ]),
      ).toBe(false)
      expect(ok(1, [...two, { p: 64, d: 2 }])).toBe(false)
      expect(
        ok(1, [
          { p: 73, d: 2 },
          { p: 60, d: 2 },
        ]),
      ).toBe(false)
    })
  })

  describe('format v2 (building pieces) and migration from v1', () => {
    const v1 = (level: number, measures: unknown[], timeSig = '2/4') => ({
      kind: 'vo-nhac-sang-tao',
      version: 1,
      title: 'cũ',
      level,
      bpm: 80,
      timeSig,
      measures,
    })
    it('stores the build', () => {
      const d = JSON.parse(serializePage(samplePage()))
      expect(d.version).toBe(2)
      expect(d.build).toEqual({ clefs: [true], sig: true, end: true })
    })
    it('round-trips a half-built page (blank, strip only, clef only)', () => {
      for (const build of [
        { clefs: [], sig: false, end: false },
        { clefs: [false], sig: false, end: false },
        { clefs: [true, false], sig: true, end: true },
      ]) {
        const page = { ...samplePage(), level: 3 as const }
        const rows = build.clefs.length
        page.piece = { timeSig: '2/4', measures: Array.from({ length: rows * 4 }, () => []), build }
        const back = parsePageJson(serializePage(page))
        expect(back.ok && back.page.piece.build).toEqual(build)
        expect(back.ok && back.page.piece.measures.length).toBe(rows * 4)
      }
    })
    it('migrates a v1 staff page to fully built, padding to whole rows', () => {
      const r = parsePage(v1(2, [[{ p: 60, d: 2 }], [], [], [], []]))
      expect(r.ok).toBe(true)
      if (!r.ok) return
      expect(r.page.piece.measures.length).toBe(8)
      expect(r.page.piece.build).toEqual({ clefs: [true, true], sig: true, end: true })
      expect(r.page.piece.measures[0]?.length).toBe(1)
    })
    it('migrates a v1 Lớp 1 page (8 measures) to two full strings', () => {
      const r = parsePage(
        v1(
          1,
          Array.from({ length: 8 }, () => []),
        ),
      )
      expect(r.ok && r.page.piece.measures.length).toBe(8)
      expect(r.ok && r.page.piece.build.clefs).toEqual([true, true])
    })
    it('still validates v1 content', () => {
      expect(parsePage(v1(2, [[{ p: 74, d: 2 }]])).ok).toBe(false)
      expect(parsePage(v1(2, [])).ok).toBe(false)
    })
    it('rejects inconsistent v2 builds', () => {
      const base = (build: unknown, measures: unknown[]) => ({
        kind: 'vo-nhac-sang-tao',
        version: 2,
        title: 't',
        level: 2,
        bpm: 80,
        timeSig: '2/4',
        build,
        measures,
      })
      const four = Array.from({ length: 4 }, () => [])
      expect(parsePage(base({ clefs: [true], sig: true, end: false }, four)).ok).toBe(true)
      expect(parsePage(base({ clefs: [true, true], sig: true, end: false }, four)).ok).toBe(false) // rows mismatch
      expect(parsePage(base({ clefs: [true], sig: true, end: false }, four.slice(0, 3))).ok).toBe(
        false,
      )
      expect(parsePage(base({ clefs: [false], sig: true, end: false }, four)).ok).toBe(false) // sig without clef
      expect(parsePage(base({ clefs: [], sig: true, end: false }, [])).ok).toBe(false)
      expect(parsePage(base(undefined, four)).ok).toBe(false)
      expect(parsePage(base({ clefs: ['x'], sig: true, end: false }, four)).ok).toBe(false)
    })
    it('rejects notes on a row without clef or signature', () => {
      const m = [[{ p: 60, d: 2 }], [], [], []]
      const base = (build: unknown) => ({
        kind: 'vo-nhac-sang-tao',
        version: 2,
        title: 't',
        level: 2,
        bpm: 80,
        timeSig: '2/4',
        build,
        measures: m,
      })
      expect(parsePage(base({ clefs: [true], sig: true, end: false })).ok).toBe(true)
      expect(parsePage(base({ clefs: [true], sig: false, end: false })).ok).toBe(false)
      expect(parsePage(base({ clefs: [false], sig: false, end: false })).ok).toBe(false)
    })
    it('a Lớp 1 string needs both slots or none (unchanged rule)', () => {
      const two = [
        { p: 60, d: 2 },
        { p: null, d: 2 },
      ]
      const ok = {
        kind: 'vo-nhac-sang-tao',
        version: 2,
        title: 't',
        level: 1,
        bpm: 80,
        timeSig: '2/4',
        build: { clefs: [false], sig: false, end: false },
        measures: [two, [], [], []],
      }
      expect(parsePage(ok).ok).toBe(true)
      expect(parsePage({ ...ok, measures: [[{ p: 60, d: 2 }], [], [], []] }).ok).toBe(false)
    })
  })
})

describe('parsing pipeline: structure first, then level rules', () => {
  const v2 = (over: Record<string, unknown>) => ({
    kind: 'vo-nhac-sang-tao',
    version: 2,
    title: 'x',
    level: 2,
    bpm: 80,
    timeSig: '2/4',
    build: { clefs: [true], sig: true, end: true },
    measures: [[], [], [], []],
    ...over,
  })
  const err = (d: unknown) => {
    const r = parsePage(d)
    return r.ok ? 'ok' : r.error
  }
  it('time signature not allowed at the level + missing measures: the structure error wins', () => {
    const d: Record<string, unknown> = v2({ timeSig: '3/4' })
    d.measures = undefined
    expect(err(d)).toBe('Thiếu các ô nhịp.')
  })
  it('time signature without clef + bad duration: the bad duration wins', () => {
    const d = v2({
      build: { clefs: [false], sig: true, end: false },
      measures: [[{ p: 60, d: 3 }], [], [], []],
    })
    expect(err(d)).toBe('Trường độ nốt không hợp lệ.')
  })
  it('overflow in measure 0 + bad duration in measure 1: the bad duration wins', () => {
    const q = { p: 60, d: 2 }
    const d = v2({ measures: [[q, q, q], [{ p: 60, d: 3 }], [], []] })
    expect(err(d)).toBe('Trường độ nốt không hợp lệ.')
  })
  it('out-of-range pitch + malformed note later: the malformed note wins', () => {
    const d = v2({ measures: [[{ p: 100, d: 2 }], [5], [], []] })
    expect(err(d)).toBe('Nốt nhạc không hợp lệ.')
  })
  it('each single fault still reports its own level-rule message', () => {
    expect(err(v2({ timeSig: '3/4' }))).toBe('Nhịp này không dùng được ở lớp đã chọn.')
    expect(err(v2({ measures: [[{ p: 100, d: 2 }], [], [], []] }))).toBe(
      'Cao độ nốt không hợp lệ hoặc nằm ngoài âm vực của lớp này.',
    )
    const q = { p: 60, d: 2 }
    expect(err(v2({ measures: [[q, q, q], [], [], []] }))).toBe('Có ô nhịp bị tràn.')
  })
})
