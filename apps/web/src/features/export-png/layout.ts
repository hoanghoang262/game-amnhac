import type { DecorTheme } from '@vonhac/contracts'

export interface ExportRect {
  x: number
  y: number
  width: number
  height: number
}

export interface ExportSheetLayout {
  scale: number
  logicalWidth: number
  logicalHeight: number
  pixelWidth: number
  pixelHeight: number
  outerMargin: number
  sheetRect: ExportRect
  headerHeight: number
  footerHeight: number
  scoreRect: ExportRect
}

export interface ThemeExportPalette {
  backdropTop: string
  backdropBottom: string
  paperFill: string
  paperBorder: string
  paperShadow: string
  accent: string
  titleInk: string
  subtitleInk: string
  showSpiral: boolean
}

const MAX_CANVAS_PIXELS = 8192
const DEFAULT_SVG_WIDTH = 960
const DEFAULT_SVG_HEIGHT = 480
const MIN_SVG_WIDTH = 320
const MIN_SVG_HEIGHT = 180

/**
 * Turn any Vietnamese/Unicode song title into a clean, filesystem-safe ASCII kebab-case stem.
 * Falls back to `bai-hat-moi` when the title has no alphanumeric characters.
 */
export function sanitizeFilename(title: string, fallback = 'bai-hat-moi'): string {
  const stem = title
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
  return stem.length > 0 ? stem : fallback
}

/** Complete PNG download filename `<sanitized-title>.png`. */
export function exportFilename(title: string): string {
  return `${sanitizeFilename(title)}.png`
}

/**
 * Compute logical and high-DPI pixel geometry for the exported storybook sheet.
 * Automatically clamps effective DPI scale if a very tall 32-bar score would exceed safe
 * browser canvas dimensions (`8192px`).
 */
export function computeExportLayout(
  svgWidth: number,
  svgHeight: number,
  desiredScale = 2,
): ExportSheetLayout {
  const safeW =
    Number.isFinite(svgWidth) && svgWidth > 0
      ? Math.max(MIN_SVG_WIDTH, Math.round(svgWidth))
      : DEFAULT_SVG_WIDTH
  const safeH =
    Number.isFinite(svgHeight) && svgHeight > 0
      ? Math.max(MIN_SVG_HEIGHT, Math.round(svgHeight))
      : DEFAULT_SVG_HEIGHT

  const outerMargin = 28
  const innerPadX = 32
  const headerHeight = 84
  const footerHeight = 32

  const sheetWidth = safeW + innerPadX * 2
  const sheetHeight = headerHeight + safeH + footerHeight

  const logicalWidth = sheetWidth + outerMargin * 2
  const logicalHeight = sheetHeight + outerMargin * 2

  const baseScale = Number.isFinite(desiredScale) && desiredScale > 0 ? desiredScale : 2
  const maxDim = Math.max(logicalWidth, logicalHeight)
  const scale =
    maxDim * baseScale > MAX_CANVAS_PIXELS
      ? Math.max(1, Math.floor((MAX_CANVAS_PIXELS / maxDim) * 100) / 100)
      : baseScale

  const pixelWidth = Math.round(logicalWidth * scale)
  const pixelHeight = Math.round(logicalHeight * scale)

  const sheetRect: ExportRect = {
    x: outerMargin,
    y: outerMargin,
    width: sheetWidth,
    height: sheetHeight,
  }

  const scoreRect: ExportRect = {
    x: outerMargin + innerPadX,
    y: outerMargin + headerHeight,
    width: safeW,
    height: safeH,
  }

  return {
    scale,
    logicalWidth,
    logicalHeight,
    pixelWidth,
    pixelHeight,
    outerMargin,
    sheetRect,
    headerHeight,
    footerHeight,
    scoreRect,
  }
}

/** Offline visual color palette per `DecorTheme` for Canvas2D sheet export. */
export function themeExportPalette(theme: DecorTheme): ThemeExportPalette {
  if (theme === 'festival') {
    return {
      backdropTop: '#fff3d6',
      backdropBottom: '#fde4d6',
      paperFill: '#fffcf5',
      paperBorder: '#e7b98a',
      paperShadow: 'rgba(107, 44, 18, 0.16)',
      accent: '#e85d26',
      titleInk: '#331e16',
      subtitleInk: '#6b4538',
      showSpiral: true,
    }
  }
  if (theme === 'minimal') {
    return {
      backdropTop: '#f4f1ea',
      backdropBottom: '#f4f1ea',
      paperFill: '#ffffff',
      paperBorder: '#d5cec2',
      paperShadow: 'rgba(31, 36, 33, 0.10)',
      accent: '#2563eb',
      titleInk: '#1c1e1d',
      subtitleInk: '#4b504e',
      showSpiral: false,
    }
  }
  return {
    backdropTop: '#dff1f7',
    backdropBottom: '#f7eed8',
    paperFill: '#fffdf6',
    paperBorder: '#dfc99e',
    paperShadow: 'rgba(60, 42, 16, 0.18)',
    accent: '#e6a817',
    titleInk: '#2b221c',
    subtitleInk: '#5e5045',
    showSpiral: true,
  }
}
