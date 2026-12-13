import type { DecorSticker, DecorStickerKind, DecorStroke, KeySig, Score } from '@vonhac/contracts'
import { ART } from '@/shared/assets/art'
import { type ExportRect, type ExportSheetLayout, themeExportPalette } from './layout'

export const EXPORT_CREDIT_LINE = 'Trường Tiểu học Thị trấn An Lão · Giáo viên: Nguyễn Thị Thúy'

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
