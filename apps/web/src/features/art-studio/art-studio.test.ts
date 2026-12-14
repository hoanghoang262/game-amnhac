import { MAX_BOOK_POINTS_PER_STROKE } from '@vonhac/contracts'
import { addBookPage, addBookStroke, insertNoteOnTrack, newCreativeScore } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import {
  circleGeometry,
  decimatePoints,
  hitTestShape,
  hitTestStroke,
  magicGlintsForStroke,
  normalizeShapeCoords,
  pointsToSmoothPath,
  shapeToSvgPath,
} from './geometry'
import {
  ART_BACKDROP_CATALOG,
  ART_BRUSH_CATALOG,
  ART_SHAPE_CATALOG,
  ART_STICKER_CATALOG,
  getArtStudio,
  resetArtStudio,
  setActiveBookPage,
  setArtState,
  UndoRevealTracker,
} from './store'

describe('art-studio geometry (1200x760 Euclidean)', () => {
  it('decimates dense pointer strokes to <= 400 integer points while preserving endpoints', () => {
    const raw: [number, number][] = []
    for (let i = 0; i < 1200; i++) {
      raw.push([40 + i * 0.9, 300 + Math.sin(i / 15) * 140 + (i % 2) * 0.2])
    }
    const reduced = decimatePoints(raw, 2, MAX_BOOK_POINTS_PER_STROKE)
    expect(reduced.length).toBeLessThanOrEqual(MAX_BOOK_POINTS_PER_STROKE)
    expect(reduced.length).toBeGreaterThan(10)
    expect(reduced[0]).toEqual([40, 300])
    for (const [x, y] of reduced) {
      expect(Number.isInteger(x)).toBe(true)
      expect(Number.isInteger(y)).toBe(true)
    }
  })

  it('produces smooth quadratic Bezier SVG paths and handles 1-point dots', () => {
    expect(pointsToSmoothPath([[100, 200]])).toContain('M 100 200')
    expect(
      pointsToSmoothPath([
        [0, 0],
        [50, 50],
        [100, 0],
      ]),
    ).toContain('Q 50 50')
  })

  it('generates deterministic magic brush sparkle glints with zero randomness', () => {
    const pts: [number, number][] = [
      [100, 100],
      [220, 140],
      [340, 180],
      [460, 220],
    ]
    const first = magicGlintsForStroke(pts, 12)
    const second = magicGlintsForStroke(pts, 12)
    expect(first.length).toBeGreaterThan(0)
    expect(first).toEqual(second)
  })

  it('locks circle shapes to exact Euclidean 1:1 width and height', () => {
    const norm = normalizeShapeCoords('circle', 200, 150, 380, 220)
    expect(Math.abs(norm.x2 - norm.x1)).toBe(Math.abs(norm.y2 - norm.y1))
    const geom = circleGeometry(norm)
    expect(geom.r).toBe(90)
    for (const kind of ['line', 'circle', 'rect', 'star', 'heart', 'cloud'] as const) {
      expect(shapeToSvgPath({ kind, x1: 100, y1: 100, x2: 260, y2: 240 })).toMatch(/^M /)
    }
  })

  it('hit-tests strokes and shapes accurately for tap-eraser', () => {
    expect(
      hitTestStroke(
        {
          id: 's1',
          brush: 'pen',
          color: '#e53935',
          width: 8,
          points: [
            [100, 100],
            [300, 100],
          ],
        },
        200,
        104,
      ),
    ).toBe(true)
    expect(
      hitTestShape(
        { id: 'sh1', kind: 'line', x1: 50, y1: 50, x2: 250, y2: 50, color: '#2563eb', width: 6 },
        150,
        52,
      ),
    ).toBe(true)
    expect(
      hitTestShape(
        { id: 'sh1', kind: 'line', x1: 50, y1: 50, x2: 250, y2: 50, color: '#2563eb', width: 6 },
        150,
        200,
      ),
    ).toBe(false)
  })
})

describe('art-studio store & M7 UndoRevealTracker', () => {
  it('detects undo/redo reveals without triggering on normal commits or song loads', () => {
    const s0 = newCreativeScore({ title: 'Bài 1' })
    const rNote = insertNoteOnTrack(s0, 'melody', 0, 0, { p: 60, d: 4 })
    if (!rNote.ok) throw new Error('expected note insert')
    const s1 = rNote.score

    const rPage = addBookPage(s1, { id: 'art-1', title: 'Trang vẽ 1' })
    if (!rPage.ok) throw new Error('expected page add')
    const s2 = rPage.score

    const rStroke = addBookStroke(s2, 'art-1', {
      id: 'st-1',
      brush: 'magic',
      color: '#e53935',
      width: 10,
      points: [
        [100, 100],
        [200, 200],
      ],
    })
    if (!rStroke.ok) throw new Error('expected stroke add')
    const s3 = rStroke.score

    const tracker = new UndoRevealTracker({
      id: 'song-1',
      score: s0,
      canUndo: false,
      canRedo: false,
    })
    // Normal commits never trigger undo-reveal
    expect(tracker.observe({ id: 'song-1', score: s1, canUndo: true, canRedo: false })).toEqual({
      kind: 'none',
    })
    expect(tracker.observe({ id: 'song-1', score: s2, canUndo: true, canRedo: false })).toEqual({
      kind: 'none',
    })
    expect(tracker.observe({ id: 'song-1', score: s3, canUndo: true, canRedo: false })).toEqual({
      kind: 'none',
    })

    // Undo stroke -> reveals art-1
    expect(tracker.observe({ id: 'song-1', score: s2, canUndo: true, canRedo: true })).toEqual({
      kind: 'undo-reveal',
      surface: 'art-1',
    })
    // Undo page add -> reveals music
    expect(tracker.observe({ id: 'song-1', score: s1, canUndo: true, canRedo: true })).toEqual({
      kind: 'undo-reveal',
      surface: 'music',
    })
    // Redo page add -> reveals art-1
    expect(tracker.observe({ id: 'song-1', score: s2, canUndo: true, canRedo: true })).toEqual({
      kind: 'undo-reveal',
      surface: 'art-1',
    })
    // Redo last item (canRedo transitions true -> false) -> reveals art-1
    expect(tracker.observe({ id: 'song-1', score: s3, canUndo: true, canRedo: false })).toEqual({
      kind: 'undo-reveal',
      surface: 'art-1',
    })

    // Song load resets cleanly
    expect(tracker.observe({ id: 'song-2', score: s0, canUndo: false, canRedo: false })).toEqual({
      kind: 'song-changed',
    })
  })

  it('maintains catalog completeness and zero OS emojis in labels (A5)', () => {
    const emojiRe = /\p{Emoji_Presentation}|\uFE0F/u
    expect(ART_BRUSH_CATALOG).toHaveLength(4)
    expect(ART_SHAPE_CATALOG).toHaveLength(6)
    expect(ART_STICKER_CATALOG).toHaveLength(19)
    expect(ART_BACKDROP_CATALOG).toHaveLength(5)
    for (const item of [
      ...ART_BRUSH_CATALOG,
      ...ART_SHAPE_CATALOG,
      ...ART_STICKER_CATALOG,
      ...ART_BACKDROP_CATALOG,
    ]) {
      expect(emojiRe.test(item.label)).toBe(false)
    }

    resetArtStudio()
    setArtState({ brush: 'watercolor', width: 16 })
    setActiveBookPage('art-1', { animate: false })
    expect(getArtStudio().activePage).toBe('art-1')
    expect(getArtStudio().brush).toBe('watercolor')
    expect(getArtStudio().width).toBe(16)
    resetArtStudio()
  })
})
