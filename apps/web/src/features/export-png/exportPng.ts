import type { Score } from '@vonhac/contracts'
import { showToast } from '@/shared/lib/toast'
import {
  drawDecorStickers,
  drawDecorStrokes,
  drawSheetFooter,
  drawSheetFrame,
  loadStickerImages,
} from './drawDecor'
import { computeExportLayout, exportFilename } from './layout'
import { cloneSvgWithInlinedStyles } from './serializeSvg'

function loadSvgAsImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('SVG image rasterization failed'))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`
  })
}

function canvasToPngUrl(canvas: HTMLCanvasElement): Promise<{ url: string; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) {
          try {
            resolve({ url: canvas.toDataURL('image/png'), revoke: () => {} })
          } catch (err) {
            reject(err)
          }
          return
        }
        const url = URL.createObjectURL(blob)
        resolve({ url, revoke: () => URL.revokeObjectURL(url) })
      }, 'image/png')
      return
    }
    try {
      resolve({ url: canvas.toDataURL('image/png'), revoke: () => {} })
    } catch (err) {
      reject(err)
    }
  })
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

/**
 * Offline-only 2x HiDPI PNG exporter for the current score sheet.
 * Renders a warm cream storybook sheet with title header, theme frame, watercolor strokes,
 * stickers, and the serialized score SVG (with inlined computed styles) onto an HTML5 `<canvas>`,
 * downloads `<sanitized-title>.png`, and shows a friendly Vietnamese toast.
 */
export async function exportScoreToPng(
  svgElement: SVGSVGElement | null,
  score: Score,
): Promise<void> {
  if (!svgElement || typeof document === 'undefined' || typeof XMLSerializer === 'undefined') {
    showToast('Chưa thể xuất ảnh bài nhạc lúc này.', 2400)
    return
  }

  try {
    const { markup, width, height } = cloneSvgWithInlinedStyles(svgElement)
    const layout = computeExportLayout(width, height, 2)

    const canvas = document.createElement('canvas')
    canvas.width = layout.pixelWidth
    canvas.height = layout.pixelHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      showToast('Trình duyệt không hỗ trợ xuất ảnh PNG.', 2400)
      return
    }

    ctx.scale(layout.scale, layout.scale)

    // 1. Warm storybook paper + header
    drawSheetFrame(ctx, layout, score)
    // 2. Watercolor brush strokes behind the musical staff
    drawDecorStrokes(ctx, score.decor.strokes, layout.scoreRect)
    // 3. Decorative stickers behind the musical staff (real watercolour .webp assets)
    const stickerImages = await loadStickerImages(score.decor.stickers)
    drawDecorStickers(ctx, score.decor.stickers, layout.scoreRect, stickerImages)
    // 4. Crisp music notation SVG on top
    const svgImage = await loadSvgAsImage(markup)
    ctx.drawImage(
      svgImage,
      layout.scoreRect.x,
      layout.scoreRect.y,
      layout.scoreRect.width,
      layout.scoreRect.height,
    )
    // 5. Subtle school & teacher credit footer
    drawSheetFooter(ctx, layout, score)

    const { url, revoke } = await canvasToPngUrl(canvas)
    try {
      triggerDownload(url, exportFilename(score.title))
    } finally {
      setTimeout(revoke, 1000)
    }

    showToast('Đã lưu ảnh bài nhạc!', 2400)
  } catch {
    showToast('Không thể lưu ảnh bài nhạc, vui lòng thử lại.', 2400)
  }
}
