import {
  DECOR_STICKER_KINDS,
  MAX_DECOR_POINTS_PER_STROKE,
  MAX_DECOR_STROKE_WIDTH,
  MIN_DECOR_STROKE_WIDTH,
} from '@vonhac/contracts'
import { newCreativeScore } from '@vonhac/core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadScore } from '@/entities/score'
import { DecorLayer } from './DecorLayer'
import { DecorPalette } from './DecorPalette'
import {
  clampPoint,
  clampUnit,
  hitTestStroke,
  makeDecorId,
  simplifyStrokePoints,
  strokePointsToPath,
} from './geometry'
import { STICKER_CATALOG, StickerArt } from './stickers'
import {
  BRUSH_WIDTHS,
  getDecorTool,
  resetDecorTool,
  setDecorTool,
  WATERCOLOR_SWATCHES,
} from './store'

describe('canvas-decor geometry helpers', () => {
  it('clamps coordinates to [0, 1] and handles non-finite inputs safely', () => {
    expect(clampUnit(-0.5)).toBe(0)
    expect(clampUnit(1.8)).toBe(1)
    expect(clampUnit(0.34567)).toBe(0.3457)
    expect(clampUnit(Number.NaN)).toBe(0)
    expect(clampPoint([-1, 2.5])).toEqual([0, 1])
  })

  it('simplifies noisy points, clamps bounds, and caps length to MAX_DECOR_POINTS_PER_STROKE', () => {
    const noisy: [number, number][] = [
      [-0.2, 0.1],
      [0.0005, 0.1005],
      [0.001, 0.1008],
      [0.5, 0.5],
      [1.4, 1.2],
    ]
    const simple = simplifyStrokePoints(noisy, 0.01)
    expect(simple[0]).toEqual([0, 0.1])
    expect(simple[simple.length - 1]).toEqual([1, 1])
    expect(simple.length).toBe(3)

    // Oversized dense stroke (> MAX_DECOR_POINTS_PER_STROKE) must be capped cleanly
    const dense: [number, number][] = Array.from({ length: 1200 }, (_, i) => [
      i / 1199,
      0.5 + 0.3 * Math.sin(i * 0.2),
    ])
    const capped = simplifyStrokePoints(dense, 0)
    expect(capped.length).toBe(MAX_DECOR_POINTS_PER_STROKE)
    expect(capped[0]).toEqual([0, 0.5])
    expect(capped[capped.length - 1]?.[0]).toBe(1)
  })

  it('generates smooth SVG paths and accurate eraser hit tests', () => {
    expect(strokePointsToPath([[0.5, 0.25]])).toBe('M 500 250 L 500 250')
    expect(
      strokePointsToPath([
        [0, 0],
        [1, 1],
      ]),
    ).toBe('M 0 0 L 1000 1000')
    expect(
      strokePointsToPath([
        [0, 0],
        [0.5, 0.5],
        [1, 0],
      ]),
    ).toContain('Q 500 500')

    const stroke = {
      id: 'st_1',
      color: '#e53935',
      width: 12,
      points: [
        [0.1, 0.5],
        [0.9, 0.5],
      ] as [number, number][],
    }
    expect(hitTestStroke(stroke, 0.5, 0.505)).toBe(true)
    expect(hitTestStroke(stroke, 0.5, 0.2)).toBe(false)
    expect(makeDecorId('st', ['st_1'])).toMatch(/^[a-zA-Z0-9_-]{1,32}$/)
  })
})

describe('canvas-decor DecorToolState store', () => {
  beforeEach(() => {
    resetDecorTool()
  })

  it('starts in off mode and updates mode, color, width, and stickerKind safely', () => {
    expect(getDecorTool().mode).toBe('off')

    setDecorTool({ mode: 'draw', color: '#43a047', width: 24 })
    expect(getDecorTool()).toMatchObject({ mode: 'draw', color: '#43a047', width: 24 })

    // Out-of-bounds widths clamp to contract limits
    setDecorTool({ width: 999 })
    expect(getDecorTool().width).toBe(MAX_DECOR_STROKE_WIDTH)
    setDecorTool({ width: -5 })
    expect(getDecorTool().width).toBe(MIN_DECOR_STROKE_WIDTH)

    // Invalid colors are ignored
    setDecorTool({ color: 'javascript:alert(1)' })
    expect(getDecorTool().color).toBe('#43a047')

    setDecorTool({ mode: 'sticker', stickerKind: 'rainbow' })
    expect(getDecorTool()).toMatchObject({ mode: 'sticker', stickerKind: 'rainbow' })
  })
})

describe('canvas-decor stickers & component rendering', () => {
  beforeEach(() => {
    resetDecorTool()
    loadScore(newCreativeScore({ bars: 4 }), 'decor-smoke')
  })

  it('covers all 12 DECOR_STICKER_KINDS with bundled watercolour assets and zero external URLs', () => {
    expect(STICKER_CATALOG.map((s) => s.kind)).toEqual([...DECOR_STICKER_KINDS])
    for (const item of STICKER_CATALOG) {
      const html = renderToStaticMarkup(createElement(StickerArt, { kind: item.kind, size: 40 }))
      expect(html).toContain('<img')
      expect(html).not.toContain('http://')
      expect(html).not.toContain('https://')
    }
  })

  it('renders DecorLayer with pointer-events:none in off mode and progressive DecorPalette', () => {
    const layerHtml = renderToStaticMarkup(createElement(DecorLayer))
    expect(layerHtml).toContain('data-decor-mode="off"')
    expect(layerHtml).toContain('pointer-events:none')

    const paletteHtml = renderToStaticMarkup(createElement(DecorPalette))
    expect(WATERCOLOR_SWATCHES.length).toBe(8)
    expect(BRUSH_WIDTHS.length).toBe(3)
    expect(paletteHtml).toContain('Đồng cỏ')
    expect(paletteHtml).toContain('Lễ hội')
    expect(paletteHtml).toContain('Giấy sạch')
    // Progressive disclosure: stickers appear when sticker mode is selected
    expect(paletteHtml).not.toContain('data-sticker="rainbow"')
    setDecorTool({ mode: 'sticker' })
    const stickerPaletteHtml = renderToStaticMarkup(createElement(DecorPalette))
    for (const kind of DECOR_STICKER_KINDS) {
      expect(stickerPaletteHtml).toContain(`data-sticker="${kind}"`)
    }
  })
})
