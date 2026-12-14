import {
  MAX_BOOK_PAGES,
  MAX_BOOK_POINTS_PER_STROKE,
  MAX_BOOK_POINTS_TOTAL,
  MAX_BOOK_SHAPES_PER_PAGE,
  MAX_BOOK_STICKERS_PER_PAGE,
  parseStoredScore,
  toStoredScore,
} from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import {
  addBookPage,
  addBookShape,
  addBookSticker,
  addBookStroke,
  changedSurface,
  clearBookPage,
  removeBookPage,
  removeBookShape,
  removeBookSticker,
  removeBookStroke,
  renameBookPage,
  setBookPageBackdrop,
  totalBookPoints,
  updateBookSticker,
} from './bookPages'
import { insertScoreNote, setDecorTheme } from './edit'
import { newScoreFromPreset } from './presets'
import { must } from './testing'

describe('bookPages CRUD, integer rounding, and M3 quota caps', () => {
  it('supports full page, stroke, shape, sticker CRUD with integer coord rounding', () => {
    let s = newScoreFromPreset('lop1', { bars: 4 })
    s = must(addBookPage(s, { id: 'p1', title: 'Bìa hoa', backdrop: 'floral-frame' }))
    expect(s.bookPages).toHaveLength(1)
    expect(s.bookPages[0]?.title).toBe('Bìa hoa')

    s = must(renameBookPage(s, 'p1', 'Tranh mùa xuân'))
    expect(s.bookPages[0]?.title).toBe('Tranh mùa xuân')

    s = must(setBookPageBackdrop(s, 'p1', 'meadow'))
    expect(s.bookPages[0]?.backdrop).toBe('meadow')

    // Fractional coordinates are rounded to integers (M3)
    s = must(
      addBookStroke(s, 'p1', {
        id: 'st-1',
        brush: 'crayon',
        color: '#e63946',
        width: 8,
        points: [
          [12.4, 34.6],
          [120.7, 250.2],
        ],
      }),
    )
    expect(s.bookPages[0]?.strokes[0]?.points).toEqual([
      [12, 35],
      [121, 250],
    ])

    s = must(
      addBookShape(s, 'p1', {
        id: 'sh-1',
        kind: 'heart',
        x1: 100.4,
        y1: 200.6,
        x2: 300.8,
        y2: 400.1,
        color: '#dc2626',
        fill: '#fecaca',
        width: 4,
      }),
    )
    expect(s.bookPages[0]?.shapes[0]).toMatchObject({ x1: 100, y1: 201, x2: 301, y2: 400 })

    s = must(
      addBookSticker(s, 'p1', {
        id: 'sk-1',
        kind: 'butterfly',
        x: 412.6,
        y: 299.3,
        scale: 1.3333,
        rot: -15.678,
        flipX: true,
      }),
    )
    expect(s.bookPages[0]?.stickers[0]).toEqual({
      id: 'sk-1',
      kind: 'butterfly',
      x: 413,
      y: 299,
      scale: 1.33,
      rot: -15.68,
      flipX: true,
    })

    s = must(updateBookSticker(s, 'p1', 'sk-1', { x: 500.4, flipX: false }))
    expect(s.bookPages[0]?.stickers[0]?.x).toBe(500)
    expect(s.bookPages[0]?.stickers[0]?.flipX).toBeUndefined()

    expect(parseStoredScore(toStoredScore(s)).ok).toBe(true)

    s = must(removeBookStroke(s, 'p1', 'st-1'))
    s = must(removeBookShape(s, 'p1', 'sh-1'))
    s = must(removeBookSticker(s, 'p1', 'sk-1'))
    expect(s.bookPages[0]?.strokes).toEqual([])
    expect(s.bookPages[0]?.shapes).toEqual([])
    expect(s.bookPages[0]?.stickers).toEqual([])

    // clearBookPage keeps title & backdrop
    s = must(
      addBookStroke(s, 'p1', {
        id: 'st-2',
        brush: 'magic',
        color: '#fbbf24',
        width: 6,
        points: [[10, 10]],
      }),
    )
    s = must(clearBookPage(s, 'p1'))
    expect(s.bookPages[0]?.strokes).toEqual([])
    expect(s.bookPages[0]?.backdrop).toBe('meadow')

    s = must(removeBookPage(s, 'p1'))
    expect(s.bookPages).toEqual([])
  })

  it('enforces M3 per-page caps and whole-book MAX_BOOK_POINTS_TOTAL = 24000 cap', () => {
    let s = newScoreFromPreset('lop1', { bars: 2 })
    for (let i = 0; i < MAX_BOOK_PAGES; i++) {
      s = must(addBookPage(s))
    }
    expect(addBookPage(s)).toEqual({ ok: false, reason: 'limit' })

    // Whole-book 24,000 point cap distributed across pages
    const ptsPerStroke = MAX_BOOK_POINTS_PER_STROKE
    const totalStrokesToFill = Math.floor(MAX_BOOK_POINTS_TOTAL / ptsPerStroke)
    for (let i = 0; i < totalStrokesToFill; i++) {
      const pageId = s.bookPages[i % MAX_BOOK_PAGES]?.id as string
      s = must(
        addBookStroke(s, pageId, {
          id: `st-${i}`,
          brush: 'pen',
          color: '#112233',
          width: 4,
          points: Array.from({ length: ptsPerStroke }, (_, j) => [j, j % 600] as [number, number]),
        }),
      )
    }
    expect(totalBookPoints(s.bookPages)).toBe(MAX_BOOK_POINTS_TOTAL)
    expect(
      addBookStroke(s, s.bookPages[0]?.id as string, {
        id: 'st-overflow',
        brush: 'pen',
        color: '#112233',
        width: 4,
        points: [[10, 10]],
      }),
    ).toEqual({ ok: false, reason: 'limit' })

    // Shape & sticker per-page caps
    let s2 = must(addBookPage(newScoreFromPreset('lop1', { bars: 1 }), { id: 'p1' }))
    for (let i = 0; i < MAX_BOOK_SHAPES_PER_PAGE; i++) {
      s2 = must(
        addBookShape(s2, 'p1', {
          id: `sh-${i}`,
          kind: 'rect',
          x1: 10,
          y1: 10,
          x2: 50,
          y2: 50,
          color: '#000',
          width: 2,
        }),
      )
    }
    expect(
      addBookShape(s2, 'p1', {
        id: 'sh-over',
        kind: 'rect',
        x1: 10,
        y1: 10,
        x2: 50,
        y2: 50,
        color: '#000',
        width: 2,
      }),
    ).toEqual({ ok: false, reason: 'limit' })

    for (let i = 0; i < MAX_BOOK_STICKERS_PER_PAGE; i++) {
      s2 = must(
        addBookSticker(s2, 'p1', { id: `sk-${i}`, kind: 'star', x: 10, y: 10, scale: 1, rot: 0 }),
      )
    }
    expect(
      addBookSticker(s2, 'p1', { id: 'sk-over', kind: 'star', x: 10, y: 10, scale: 1, rot: 0 }),
    ).toEqual({ ok: false, reason: 'limit' })
  })
})

describe('M7 changedSurface ("undo reveals")', () => {
  it('detects music edits, added/modified/removed art pages, and no-op', () => {
    const s0 = newScoreFromPreset('lop1', { bars: 4 })
    expect(changedSurface(s0, s0)).toBeNull()

    const sNote = must(insertScoreNote(s0, 0, 0, { p: 60, d: 4 }))
    expect(changedSurface(s0, sNote)).toBe('music')
    expect(changedSurface(sNote, s0)).toBe('music')

    const sDecor = setDecorTheme(s0, 'festival')
    expect(changedSurface(s0, sDecor)).toBe('music')

    const sP1 = must(addBookPage(s0, { id: 'art-1' }))
    expect(changedSurface(s0, sP1)).toBe('art-1')

    const sP2 = must(addBookPage(sP1, { id: 'art-2' }))
    expect(changedSurface(sP1, sP2)).toBe('art-2')

    const sStroke = must(
      addBookStroke(sP2, 'art-2', {
        id: 'st-1',
        brush: 'pen',
        color: '#112233',
        width: 4,
        points: [[10, 20]],
      }),
    )
    expect(changedSurface(sP2, sStroke)).toBe('art-2')
    expect(changedSurface(sStroke, sP2)).toBe('art-2')

    // Removing art-2 reveals nearest remaining page art-1; removing art-1 reveals 'music'
    const sRem2 = must(removeBookPage(sP2, 'art-2'))
    expect(changedSurface(sP2, sRem2)).toBe('art-1')
    const sRem1 = must(removeBookPage(sRem2, 'art-1'))
    expect(changedSurface(sRem2, sRem1)).toBe('music')
  })
})
