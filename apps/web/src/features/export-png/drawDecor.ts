import {
  BOOK_PAGE_HEIGHT,
  BOOK_PAGE_WIDTH,
  type BookBackdropId,
  type BookPage,
  type BookShape,
  type BookSticker,
  type BookStroke,
  type DecorSticker,
  type DecorStickerKind,
  type DecorStroke,
  type KeySig,
  type Score,
} from '@vonhac/contracts'
import { ART } from '@/shared/assets/art'
import { type ExportRect, type ExportSheetLayout, themeExportPalette } from './layout'

export const EXPORT_CREDIT_LINE = 'Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy'

const KEY_LABELS: Record<KeySig, string> = {
  C: 'Đô trưởng',
  G: 'Son trưởng',
  F: 'Pha trưởng',
  D: 'Rê trưởng',
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
  ctx.lineTo(x, y + rad)
  ctx.quadraticCurveTo(x, y, x + rad, y)
  ctx.closePath()
}

/** Draw the warm storybook backdrop, cream notebook sheet, spiral loops, and title header. */
export function drawSheetFrame(
  ctx: CanvasRenderingContext2D,
  layout: ExportSheetLayout,
  score: Score,
): void {
  const palette = themeExportPalette(score.decor.theme)
  const { logicalWidth, logicalHeight, sheetRect, headerHeight } = layout

  // 1. Theme backdrop wash
  const bg = ctx.createLinearGradient(0, 0, 0, logicalHeight)
  bg.addColorStop(0, palette.backdropTop)
  bg.addColorStop(1, palette.backdropBottom)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, logicalWidth, logicalHeight)

  // 2. Soft cream storybook sheet with tactile drop shadow
  ctx.save()
  ctx.shadowColor = palette.paperShadow
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 8
  roundedRectPath(ctx, sheetRect.x, sheetRect.y, sheetRect.width, sheetRect.height, 20)
  ctx.fillStyle = palette.paperFill
  ctx.fill()
  ctx.restore()

  roundedRectPath(ctx, sheetRect.x, sheetRect.y, sheetRect.width, sheetRect.height, 20)
  ctx.strokeStyle = palette.paperBorder
  ctx.lineWidth = 2
  ctx.stroke()

  // 3. Optional spiral notebook rings along top edge
  if (palette.showSpiral) {
    const startX = sheetRect.x + 42
    const endX = sheetRect.x + sheetRect.width - 42
    const step = 36
    ctx.save()
    for (let x = startX; x <= endX; x += step) {
      // Punched hole
      ctx.beginPath()
      ctx.arc(x, sheetRect.y + 12, 4, 0, Math.PI * 2)
      ctx.fillStyle = palette.paperBorder
      ctx.fill()
      // Metallic loop
      ctx.beginPath()
      ctx.arc(x, sheetRect.y + 2, 10, Math.PI * 1.1, Math.PI * 1.9)
      ctx.strokeStyle = '#9c8360'
      ctx.lineWidth = 2.6
      ctx.lineCap = 'round'
      ctx.stroke()
    }
    ctx.restore()
  }

  // 4. Title header & musical metadata
  const centerX = sheetRect.x + sheetRect.width / 2
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = palette.titleInk
  ctx.font = '800 26px "Quicksand", "Be Vietnam Pro", system-ui, sans-serif'
  ctx.fillText(score.title || 'Bài hát mới', centerX, sheetRect.y + 42, sheetRect.width - 64)

  const bars = score.melody.bars.length
  const meta = `Nhịp ${score.timeSig}  ·  ${KEY_LABELS[score.key]}  ·  ${bars} ô nhịp  ·  ${score.bpm} BPM`
  ctx.fillStyle = palette.subtitleInk
  ctx.font = '600 13px "Be Vietnam Pro", system-ui, sans-serif'
  ctx.fillText(meta, centerX, sheetRect.y + 68, sheetRect.width - 64)

  // Subtle divider line below header
  ctx.beginPath()
  ctx.moveTo(sheetRect.x + 28, sheetRect.y + headerHeight - 4)
  ctx.lineTo(sheetRect.x + sheetRect.width - 28, sheetRect.y + headerHeight - 4)
  ctx.strokeStyle = palette.paperBorder
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

/** Draw the subtle school & teacher credit line at the bottom of the exported PNG sheet. */
export function drawSheetFooter(
  ctx: CanvasRenderingContext2D,
  layout: ExportSheetLayout,
  score: Score,
): void {
  const palette = themeExportPalette(score.decor.theme)
  const { sheetRect, footerHeight } = layout
  const footerTop = sheetRect.y + sheetRect.height - footerHeight
  const centerX = sheetRect.x + sheetRect.width / 2

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(sheetRect.x + 28, footerTop + 4)
  ctx.lineTo(sheetRect.x + sheetRect.width - 28, footerTop + 4)
  ctx.strokeStyle = palette.paperBorder
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.globalAlpha = 0.85
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = palette.subtitleInk
  ctx.font = '600 11.5px "Be Vietnam Pro", system-ui, sans-serif'
  ctx.fillText(EXPORT_CREDIT_LINE, centerX, footerTop + footerHeight * 0.56, sheetRect.width - 56)
  ctx.restore()
}

/** Render all `score.decor.strokes` in normalized `[0, 1]` coordinates inside `rect`. */
export function drawDecorStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: readonly DecorStroke[],
  rect: ExportRect,
): void {
  if (strokes.length === 0) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(rect.x, rect.y, rect.width, rect.height)
  ctx.clip()
  ctx.globalAlpha = 0.72
  ctx.globalCompositeOperation = 'multiply'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  for (const stroke of strokes) {
    const pts = stroke.points
    const first = pts[0]
    if (!first) continue
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.width
    ctx.beginPath()

    const x0 = rect.x + first[0] * rect.width
    const y0 = rect.y + first[1] * rect.height
    ctx.moveTo(x0, y0)

    if (pts.length === 1) {
      ctx.lineTo(x0 + 0.01, y0)
    } else if (pts.length === 2) {
      const second = pts[1]
      if (second) {
        ctx.lineTo(rect.x + second[0] * rect.width, rect.y + second[1] * rect.height)
      }
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const cur = pts[i]
        const next = pts[i + 1]
        if (!cur || !next) continue
        const cx = rect.x + cur[0] * rect.width
        const cy = rect.y + cur[1] * rect.height
        const nx = rect.x + next[0] * rect.width
        const ny = rect.y + next[1] * rect.height
        ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2)
      }
      const last = pts[pts.length - 1]
      if (last) {
        ctx.lineTo(rect.x + last[0] * rect.width, rect.y + last[1] * rect.height)
      }
    }
    ctx.stroke()
  }
  ctx.restore()
}

const INK = '#3c2614'

/** Draw one charming storybook sticker centered at `(0, 0)` within roughly `[-24, 24]`. */
function drawStickerVector(ctx: CanvasRenderingContext2D, kind: DecorStickerKind): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  ctx.lineWidth = 2

  switch (kind) {
    case 'star': {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI / 2
        const r = i % 2 === 0 ? 22 : 10
        const px = Math.cos(angle) * r
        const py = Math.sin(angle) * r
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fillStyle = '#fdd835'
      ctx.fill()
      ctx.stroke()
      return
    }
    case 'heart': {
      ctx.beginPath()
      ctx.moveTo(0, 18)
      ctx.bezierCurveTo(-22, 4, -22, -16, -9, -16)
      ctx.bezierCurveTo(-3, -16, 0, -10, 0, -8)
      ctx.bezierCurveTo(0, -10, 3, -16, 9, -16)
      ctx.bezierCurveTo(22, -16, 22, 4, 0, 18)
      ctx.closePath()
      ctx.fillStyle = '#ef5350'
      ctx.fill()
      ctx.stroke()
      return
    }
    case 'sun': {
      ctx.save()
      ctx.strokeStyle = '#fb8c00'
      ctx.lineWidth = 3
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i
        ctx.beginPath()
        ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16)
        ctx.lineTo(Math.cos(a) * 23, Math.sin(a) * 23)
        ctx.stroke()
      }
      ctx.restore()
      ctx.beginPath()
      ctx.arc(0, 0, 13, 0, Math.PI * 2)
      ctx.fillStyle = '#ffd54f'
      ctx.fill()
      ctx.stroke()
      return
    }
    case 'flower': {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i
        ctx.beginPath()
        ctx.arc(Math.cos(a) * 12, Math.sin(a) * 12, 8, 0, Math.PI * 2)
        ctx.fillStyle = i % 2 === 0 ? '#ff8fab' : '#ffb3c6'
        ctx.fill()
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(0, 0, 9, 0, Math.PI * 2)
      ctx.fillStyle = '#fdd835'
      ctx.fill()
      ctx.stroke()
      return
    }
    case 'note': {
      ctx.beginPath()
      ctx.moveTo(-6, 12)
      ctx.lineTo(-6, -14)
      ctx.lineTo(14, -18)
      ctx.lineTo(14, 6)
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(-11, 13, 7, 5, -0.3, 0, Math.PI * 2)
      ctx.fillStyle = '#e53935'
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(9, 8, 7, 5, -0.3, 0, Math.PI * 2)
      ctx.fillStyle = '#fb8c00'
      ctx.fill()
      ctx.stroke()
      return
    }
    case 'rainbow': {
      const bands: [number, string][] = [
        [20, '#e53935'],
        [15, '#fb8c00'],
        [10, '#fdd835'],
        [5, '#43a047'],
      ]
      ctx.save()
      ctx.lineWidth = 4.5
      for (const [r, col] of bands) {
        ctx.beginPath()
        ctx.arc(0, 10, r, Math.PI, 0)
        ctx.strokeStyle = col
        ctx.stroke()
      }
      ctx.restore()
      ctx.fillStyle = '#ffffff'
      for (const cx of [-16, 16]) {
        ctx.beginPath()
        ctx.ellipse(cx, 12, 7, 5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
      return
    }
    case 'cloud': {
      ctx.fillStyle = '#e1f5fe'
      ctx.beginPath()
      ctx.arc(-10, 4, 9, 0, Math.PI * 2)
      ctx.arc(0, -3, 11, 0, Math.PI * 2)
      ctx.arc(11, 4, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      return
    }
    case 'bird': {
      ctx.fillStyle = '#4fc3f7'
      ctx.beginPath()
      ctx.ellipse(-1, 2, 15, 11, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#fb8c00'
      ctx.beginPath()
      ctx.moveTo(13, -2)
      ctx.lineTo(22, 1)
      ctx.lineTo(13, 5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = INK
      ctx.beginPath()
      ctx.arc(7, -2, 2, 0, Math.PI * 2)
      ctx.fill()
      return
    }
    case 'butterfly': {
      ctx.fillStyle = '#ba68c8'
      ctx.beginPath()
      ctx.ellipse(-11, -5, 10, 8, -0.3, 0, Math.PI * 2)
      ctx.ellipse(11, -5, 10, 8, 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#ff8a65'
      ctx.beginPath()
      ctx.ellipse(-9, 8, 8, 6, 0.25, 0, Math.PI * 2)
      ctx.ellipse(9, 8, 8, 6, -0.25, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#5d4037'
      ctx.fillRect(-2.5, -12, 5, 24)
      return
    }
    case 'drum': {
      ctx.fillStyle = '#e53935'
      roundedRectPath(ctx, -15, -6, 30, 20, 4)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#fff8e1'
      ctx.beginPath()
      ctx.ellipse(0, -6, 15, 5, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      return
    }
    case 'piano': {
      ctx.fillStyle = '#8d5524'
      roundedRectPath(ctx, -20, -12, 40, 24, 5)
      ctx.fill()
      ctx.stroke()
      const keyColors = ['#ef9a9a', '#ffcc80', '#fff59d', '#a5d6a7', '#81d4fa']
      keyColors.forEach((col, i) => {
        ctx.fillStyle = col
        ctx.fillRect(-16 + i * 6.4, -7, 6, 15)
        ctx.strokeRect(-16 + i * 6.4, -7, 6, 15)
      })
      return
    }
    case 'leaf': {
      ctx.fillStyle = '#66bb6a'
      ctx.beginPath()
      ctx.moveTo(-16, 14)
      ctx.quadraticCurveTo(-16, -12, 16, -16)
      ctx.quadraticCurveTo(14, 14, -16, 14)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-17, 15)
      ctx.lineTo(10, -10)
      ctx.stroke()
      return
    }
  }
}

/** Preload bundled watercolour `.webp` sticker images for Canvas2D export. */
export async function loadStickerImages(
  stickers: readonly DecorSticker[],
): Promise<Map<DecorStickerKind, HTMLImageElement>> {
  const map = new Map<DecorStickerKind, HTMLImageElement>()
  if (typeof Image === 'undefined' || stickers.length === 0) return map
  const unique = [...new Set(stickers.map((s) => s.kind))]
  await Promise.all(
    unique.map(
      (kind) =>
        new Promise<void>((resolve) => {
          const img = new Image()
          img.decoding = 'async'
          img.onload = () => {
            map.set(kind, img)
            resolve()
          }
          img.onerror = () => resolve()
          img.src = ART.stickers[kind]
        }),
    ),
  )
  return map
}

/** Render all `score.decor.stickers` onto the Canvas2D sheet behind the music notation. */
export function drawDecorStickers(
  ctx: CanvasRenderingContext2D,
  stickers: readonly DecorSticker[],
  rect: ExportRect,
  images?: ReadonlyMap<DecorStickerKind, HTMLImageElement>,
): void {
  if (stickers.length === 0) return
  for (const sticker of stickers) {
    ctx.save()
    const cx = rect.x + sticker.x * rect.width
    const cy = rect.y + sticker.y * rect.height
    ctx.translate(cx, cy)
    ctx.rotate((sticker.rot * Math.PI) / 180)
    ctx.scale(sticker.scale, sticker.scale)
    const img = images?.get(sticker.kind)
    if (img) {
      ctx.drawImage(img, -28, -28, 56, 56)
    } else {
      drawStickerVector(ctx, sticker.kind)
    }
    ctx.restore()
  }
}

/** Preload an offline bundled backdrop `.webp` image for Canvas2D Art page export. */
export async function loadBookBackdropImage(
  backdrop: BookBackdropId,
): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return null
  const src =
    backdrop === 'floral-frame'
      ? ART.v9FloralFrame
      : backdrop === 'meadow'
        ? ART.v9Meadow
        : backdrop === 'festival'
          ? ART.v9FestivalStage
          : null
  if (!src) return null
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Preload bundled watercolour `.webp` images for `BookSticker[]`. */
export async function loadBookStickerImages(
  stickers: readonly BookSticker[],
): Promise<Map<DecorStickerKind, HTMLImageElement>> {
  const map = new Map<DecorStickerKind, HTMLImageElement>()
  if (typeof Image === 'undefined' || stickers.length === 0) return map
  const unique = [...new Set(stickers.map((s) => s.kind))]
  await Promise.all(
    unique.map(
      (kind) =>
        new Promise<void>((resolve) => {
          const img = new Image()
          img.decoding = 'async'
          img.onload = () => {
            map.set(kind, img)
            resolve()
          }
          img.onerror = () => resolve()
          img.src = ART.stickers[kind]
        }),
    ),
  )
  return map
}

function drawBookStrokePath(ctx: CanvasRenderingContext2D, pts: readonly [number, number][]): void {
  const first = pts[0]
  if (!first) return
  ctx.beginPath()
  ctx.moveTo(first[0], first[1])
  if (pts.length === 1) {
    ctx.lineTo(first[0] + 0.1, first[1])
  } else if (pts.length === 2) {
    const second = pts[1]
    if (second) ctx.lineTo(second[0], second[1])
  } else {
    for (let i = 1; i < pts.length - 1; i++) {
      const cur = pts[i]
      const next = pts[i + 1]
      if (!cur || !next) continue
      ctx.quadraticCurveTo(cur[0], cur[1], (cur[0] + next[0]) / 2, (cur[1] + next[1]) / 2)
    }
    const last = pts[pts.length - 1]
    if (last) ctx.lineTo(last[0], last[1])
  }
}

function drawBookShape(ctx: CanvasRenderingContext2D, shape: BookShape): void {
  const x = Math.min(shape.x1, shape.x2)
  const y = Math.min(shape.y1, shape.y2)
  const w = Math.abs(shape.x2 - shape.x1)
  const h = Math.abs(shape.y2 - shape.y1)
  const cx = x + w / 2
  const cy = y + h / 2

  ctx.save()
  ctx.strokeStyle = shape.color
  ctx.lineWidth = shape.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()

  switch (shape.kind) {
    case 'line':
      ctx.moveTo(shape.x1, shape.y1)
      ctx.lineTo(shape.x2, shape.y2)
      break
    case 'rect':
      roundedRectPath(ctx, x, y, w, h, Math.min(14, w * 0.14, h * 0.14))
      break
    case 'circle': {
      const r = Math.max(1, Math.min(w, h) / 2)
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      break
    }
    case 'star': {
      const rx = Math.max(2, w / 2)
      const ry = Math.max(2, h / 2)
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI / 2
        const ratio = i % 2 === 0 ? 1 : 0.44
        const px = cx + Math.cos(angle) * rx * ratio
        const py = cy + Math.sin(angle) * ry * ratio
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
    case 'heart': {
      const topY = y + h * 0.3
      const botY = y + h
      ctx.moveTo(cx, botY)
      ctx.bezierCurveTo(x + w * 0.06, y + h * 0.68, x, y + h * 0.36, x + w * 0.14, y + h * 0.16)
      ctx.bezierCurveTo(x + w * 0.28, y - h * 0.02, x + w * 0.48, y + h * 0.08, cx, topY)
      ctx.bezierCurveTo(
        x + w * 0.52,
        y + h * 0.08,
        x + w * 0.72,
        y - h * 0.02,
        x + w * 0.86,
        y + h * 0.16,
      )
      ctx.bezierCurveTo(x + w, y + h * 0.36, x + w * 0.94, y + h * 0.68, cx, botY)
      ctx.closePath()
      break
    }
    case 'cloud': {
      const base = y + h * 0.86
      ctx.moveTo(x + w * 0.22, base)
      ctx.bezierCurveTo(x + w * 0.04, base, x, y + h * 0.56, x + w * 0.14, y + h * 0.46)
      ctx.bezierCurveTo(
        x + w * 0.16,
        y + h * 0.22,
        x + w * 0.36,
        y + h * 0.14,
        x + w * 0.46,
        y + h * 0.24,
      )
      ctx.bezierCurveTo(
        x + w * 0.56,
        y + h * 0.04,
        x + w * 0.82,
        y + h * 0.14,
        x + w * 0.82,
        y + h * 0.38,
      )
      ctx.bezierCurveTo(x + w * 0.98, y + h * 0.42, x + w, base, x + w * 0.78, base)
      ctx.closePath()
      break
    }
  }

  if (shape.kind !== 'line' && shape.fill) {
    ctx.fillStyle = shape.fill
    ctx.fill()
  }
  ctx.stroke()
  ctx.restore()
}

function drawBookStroke(ctx: CanvasRenderingContext2D, stroke: BookStroke): void {
  if (stroke.points.length === 0) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = stroke.color
  if (stroke.brush === 'watercolor') {
    ctx.globalAlpha = 0.22
    ctx.lineWidth = stroke.width * 1.48
    drawBookStrokePath(ctx, stroke.points)
    ctx.stroke()
    ctx.globalAlpha = 0.56
    ctx.lineWidth = stroke.width
    drawBookStrokePath(ctx, stroke.points)
    ctx.stroke()
  } else if (stroke.brush === 'magic') {
    ctx.globalAlpha = 0.24
    ctx.lineWidth = stroke.width * 1.65
    drawBookStrokePath(ctx, stroke.points)
    ctx.stroke()
    ctx.globalAlpha = 0.94
    ctx.lineWidth = stroke.width
    drawBookStrokePath(ctx, stroke.points)
    ctx.stroke()
  } else {
    ctx.globalAlpha = stroke.brush === 'crayon' ? 0.86 : 0.96
    ctx.lineWidth = stroke.width
    drawBookStrokePath(ctx, stroke.points)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Render a `1200x760` Euclidean `BookPage` (backdrop, strokes, geometric shapes, watercolour stickers)
 * cleanly inside `rect` with uniform aspect-preserving scaling.
 */
export function drawBookPage(
  ctx: CanvasRenderingContext2D,
  page: BookPage,
  rect: ExportRect,
  backdropImg: HTMLImageElement | null,
  stickerImages: ReadonlyMap<DecorStickerKind, HTMLImageElement>,
): void {
  ctx.save()
  roundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, 14)
  ctx.clip()

  const sx = rect.width / BOOK_PAGE_WIDTH
  const sy = rect.height / BOOK_PAGE_HEIGHT
  ctx.translate(rect.x, rect.y)
  ctx.scale(sx, sy)

  // 1. Backdrop
  ctx.fillStyle = '#fffdf6'
  ctx.fillRect(0, 0, BOOK_PAGE_WIDTH, BOOK_PAGE_HEIGHT)
  if (backdropImg) {
    ctx.save()
    ctx.globalAlpha = page.backdrop === 'floral-frame' ? 1 : 0.34
    ctx.drawImage(backdropImg, 0, 0, BOOK_PAGE_WIDTH, BOOK_PAGE_HEIGHT)
    ctx.restore()
  } else if (page.backdrop === 'dotted') {
    ctx.fillStyle = '#d3c2a4'
    for (let y = 16; y < BOOK_PAGE_HEIGHT; y += 32) {
      for (let x = 16; x < BOOK_PAGE_WIDTH; x += 32) {
        ctx.beginPath()
        ctx.arc(x, y, 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  // 2. Strokes
  for (const stroke of page.strokes) {
    drawBookStroke(ctx, stroke)
  }

  // 3. Shapes
  for (const shape of page.shapes) {
    drawBookShape(ctx, shape)
  }

  // 4. Stickers
  for (const sticker of page.stickers) {
    ctx.save()
    ctx.translate(sticker.x, sticker.y)
    ctx.rotate((sticker.rot * Math.PI) / 180)
    ctx.scale(sticker.flipX ? -sticker.scale : sticker.scale, sticker.scale)
    const img = stickerImages.get(sticker.kind)
    if (img) {
      ctx.drawImage(img, -56, -56, 112, 112)
    } else {
      ctx.scale(2, 2)
      drawStickerVector(ctx, sticker.kind)
    }
    ctx.restore()
  }

  ctx.restore()
}
