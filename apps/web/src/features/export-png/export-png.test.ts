import { BOOK_PAGE_HEIGHT, BOOK_PAGE_WIDTH, type BookPage } from '@vonhac/contracts'
import { newCreativeScore } from '@vonhac/core'
import { describe, expect, it, vi } from 'vitest'
import { drawBookPage, drawSheetFooter, EXPORT_CREDIT_LINE } from './drawDecor'
import { exportArtPageToPng, exportScoreToPng } from './exportPng'
import { computeExportLayout, exportFilename, sanitizeFilename, themeExportPalette } from './layout'

describe('export-png filename sanitization', () => {
  it('converts Vietnamese titles with diacritics and đ/Đ into clean kebab-case filenames', () => {
    expect(sanitizeFilename('Đàn Gà Con Vui Tươi!')).toBe('dan-ga-con-vui-tuoi')
    expect(sanitizeFilename('Bài hát mùa xuân (Lớp 2)')).toBe('bai-hat-mua-xuan-lop-2')
    expect(exportFilename('Chú Ếch Con')).toBe('chu-ech-con.png')
  })

  it('falls back gracefully on empty, punctuation-only, or overly long titles', () => {
    expect(sanitizeFilename('')).toBe('bai-hat-moi')
    expect(sanitizeFilename('   !!! ???   ')).toBe('bai-hat-moi')
    expect(exportFilename('')).toBe('bai-hat-moi.png')

    const long = sanitizeFilename('a'.repeat(120))
    expect(long.length).toBeLessThanOrEqual(60)
  })
})

describe('export-png canvas layout math & themes', () => {
  it('computes 2x HiDPI pixel dimensions and aligned scoreRect inside sheetRect', () => {
    const layout = computeExportLayout(900, 500, 2)
    expect(layout.scale).toBe(2)
    expect(layout.scoreRect.width).toBe(900)
    expect(layout.scoreRect.height).toBe(500)
    expect(layout.pixelWidth).toBe(layout.logicalWidth * 2)
    expect(layout.pixelHeight).toBe(layout.logicalHeight * 2)
    expect(layout.scoreRect.x).toBeGreaterThan(layout.sheetRect.x)
    expect(layout.scoreRect.y).toBe(layout.sheetRect.y + layout.headerHeight)
    expect(layout.scoreRect.y + layout.scoreRect.height + layout.footerHeight).toBe(
      layout.sheetRect.y + layout.sheetRect.height,
    )
  })

  it('guards against zero/NaN SVG dimensions and caps extreme heights within 8192px', () => {
    const fallback = computeExportLayout(0, Number.NaN, 2)
    expect(fallback.scoreRect.width).toBe(960)
    expect(fallback.scoreRect.height).toBe(480)
    expect(fallback.pixelWidth).toBeGreaterThan(0)

    const huge = computeExportLayout(1000, 6000, 2)
    expect(huge.pixelHeight).toBeLessThanOrEqual(8192)
    expect(huge.scale).toBeLessThan(2)
    expect(huge.scale).toBeGreaterThanOrEqual(1)
  })

  it('returns distinct palettes for meadow, festival, and minimal themes', () => {
    expect(themeExportPalette('meadow').showSpiral).toBe(true)
    expect(themeExportPalette('festival').accent).toBe('#e85d26')
    expect(themeExportPalette('minimal').showSpiral).toBe(false)
    expect(themeExportPalette('minimal').paperFill).toBe('#ffffff')
  })

  it('handles null SVG or headless environments without throwing', async () => {
    const score = newCreativeScore({ title: 'Thử nghiệm' })
    await expect(exportScoreToPng(null, score)).resolves.toBeUndefined()
  })

  it('draws the school and teacher credit line in the sheet footer', () => {
    const score = newCreativeScore({ title: 'Bài hát lớp em' })
    const layout = computeExportLayout(900, 500, 2)
    const fillText = vi.fn()
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fillText,
      strokeStyle: '',
      fillStyle: '',
      globalAlpha: 1,
      lineWidth: 1,
      textAlign: 'left',
      textBaseline: 'alphabetic',
      font: '',
    } as unknown as CanvasRenderingContext2D

    drawSheetFooter(ctx, layout, score)

    expect(fillText).toHaveBeenCalledTimes(1)
    expect(fillText.mock.calls[0]?.[0]).toBe(EXPORT_CREDIT_LINE)
    expect(EXPORT_CREDIT_LINE).toBe('Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy')
  })

  it('draws a 1200x760 BookPage with strokes, shapes, and stickers cleanly onto Canvas2D', async () => {
    const score = newCreativeScore({ title: 'Tranh âm nhạc' })
    const artPage: BookPage = {
      id: 'art-1',
      kind: 'art',
      title: 'Trang vẽ 1',
      backdrop: 'dotted',
      strokes: [
        {
          id: 'st-1',
          brush: 'magic',
          color: '#e53935',
          width: 10,
          points: [
            [100, 100],
            [300, 200],
            [500, 150],
          ],
        },
      ],
      shapes: [
        {
          id: 'sh-1',
          kind: 'circle',
          x1: 200,
          y1: 200,
          x2: 360,
          y2: 360,
          color: '#2563eb',
          fill: '#dbeafe',
          width: 6,
        },
      ],
      stickers: [{ id: 'sk-1', kind: 'star', x: 600, y: 380, scale: 1.2, rot: 15, flipX: true }],
    }

    const stroke = vi.fn()
    const fill = vi.fn()
    const arc = vi.fn()
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      clip: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc,
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      stroke,
      fill,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D

    const layout = computeExportLayout(BOOK_PAGE_WIDTH, BOOK_PAGE_HEIGHT, 2)
    drawBookPage(ctx, artPage, layout.scoreRect, null, new Map())
    expect(stroke).toHaveBeenCalled()
    expect(fill).toHaveBeenCalled()
    expect(arc).toHaveBeenCalled()

    await expect(exportArtPageToPng(score, artPage)).resolves.toBeUndefined()
    await expect(exportScoreToPng(null, score, { artPage })).resolves.toBeUndefined()
  })
})
