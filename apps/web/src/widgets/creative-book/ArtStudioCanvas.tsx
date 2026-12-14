import {
  BOOK_PAGE_HEIGHT,
  BOOK_PAGE_WIDTH,
  type BookShape,
  type BookSticker,
  type BookStroke,
  MAX_BOOK_POINTS_PER_STROKE,
  MAX_DECOR_STICKER_ROT,
  MAX_DECOR_STICKER_SCALE,
  MIN_DECOR_STICKER_ROT,
  MIN_DECOR_STICKER_SCALE,
} from '@vonhac/contracts'
import {
  addBookShape,
  addBookSticker,
  addBookStroke,
  removeBookShape,
  removeBookSticker,
  removeBookStroke,
  updateBookSticker,
} from '@vonhac/core'
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { commit, getEditor, redo, undo, useEditor } from '@/entities/score'
import {
  ART_VIEWBOX,
  circleGeometry,
  clampArtPoint,
  clientToSvgPoint,
  decimatePoints,
  getArtStudio,
  hitTestShape,
  hitTestStroke,
  magicGlintsForStroke,
  nextArtItemId,
  normalizeShapeCoords,
  pointsToSmoothPath,
  setArtSelection,
  setArtState,
  shapeBounds,
  shapeToSvgPath,
  sparkleStarPath,
  useArtStudio,
} from '@/features/art-studio'
import { togglePlay, usePlayback } from '@/features/playback'
import { ART } from '@/shared/assets/art'
import { isTypingTarget, keyBelongsToTarget } from '@/shared/lib/keyboardTarget'
import { showToast } from '@/shared/lib/toast'

export interface ArtStudioCanvasProps {
  pageId: string
  /** True when this art page is the sole active page (M6 keyboard owner). */
  active?: boolean
  /** Read-only display mode (used in StageMode TV presentation). */
  readOnly?: boolean
  /** Compact layout when rendered inside a 2-page desktop spread. */
  compact?: boolean
  /** Optional SVG element ref for PNG export. */
  svgRef?: RefObject<SVGSVGElement | null>
}

const STICKER_HALF = 56
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

type StickerDragKind = 'move' | 'scale' | 'rotate'

interface StickerPreview {
  id: string
  x: number
  y: number
  scale: number
  rot: number
  flipX?: boolean
}

function PlayMiniSvg({ playing }: { playing: boolean }) {
  if (playing) {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4.2 2.8L13.2 8l-9 5.2V2.8z" fill="currentColor" />
    </svg>
  )
}

function StrokeElement({ stroke }: { stroke: BookStroke }) {
  const d = pointsToSmoothPath(stroke.points)
  if (!d) return null

  if (stroke.brush === 'watercolor') {
    return (
      <g data-art-stroke={stroke.id} data-brush="watercolor">
        <path
          d={d}
          fill="none"
          stroke={stroke.color}
          strokeWidth={Math.round(stroke.width * 1.48)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.22}
        />
        <path
          d={d}
          fill="none"
          stroke={stroke.color}
          strokeWidth={stroke.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.56}
        />
      </g>
    )
  }

  if (stroke.brush === 'crayon') {
    return (
      <g data-art-stroke={stroke.id} data-brush="crayon">
        <path
          d={d}
          fill="none"
          stroke={stroke.color}
          strokeWidth={stroke.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.86}
        />
        <path
          d={d}
          fill="none"
          stroke="#fffdf6"
          strokeWidth={Math.max(1.5, stroke.width * 0.28)}
          strokeDasharray={`${Math.max(2, Math.round(stroke.width * 0.3))} ${Math.max(4, Math.round(stroke.width * 0.6))}`}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.36}
        />
      </g>
    )
  }

  if (stroke.brush === 'magic') {
    const glints = magicGlintsForStroke(stroke.points, stroke.width)
    return (
      <g data-art-stroke={stroke.id} data-brush="magic">
        <path
          d={d}
          fill="none"
          stroke={stroke.color}
          strokeWidth={Math.round(stroke.width * 1.65)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.24}
        />
        <path
          d={d}
          fill="none"
          stroke={stroke.color}
          strokeWidth={stroke.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.94}
        />
        {glints.map((g) => (
          <path
            key={`${stroke.id}-${g.x}-${g.y}-${g.r}-${g.rot}`}
            d={sparkleStarPath(g.x, g.y, g.r)}
            fill={g.fill}
            stroke={stroke.color}
            strokeWidth={0.8}
            transform={g.rot !== 0 ? `rotate(${g.rot} ${g.x} ${g.y})` : undefined}
            opacity={0.94}
          />
        ))}
      </g>
    )
  }

  return (
    <path
      data-art-stroke={stroke.id}
      data-brush="pen"
      d={d}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={0.96}
    />
  )
}

function ShapeElement({ shape, onSelect }: { shape: BookShape; onSelect?: (id: string) => void }) {
  const fill = shape.kind === 'line' ? 'none' : (shape.fill ?? 'none')
  if (shape.kind === 'circle') {
    const { cx, cy, r } = circleGeometry(shape)
    return (
      <circle
        data-art-shape={shape.id}
        data-art-shape-kind="circle"
        cx={cx}
        cy={cy}
        r={Math.max(1, r)}
        fill={fill}
        stroke={shape.color}
        strokeWidth={shape.width}
        strokeLinecap="round"
        strokeLinejoin="round"
        onClick={onSelect ? () => onSelect(shape.id) : undefined}
      />
    )
  }
  return (
    <path
      data-art-shape={shape.id}
      data-art-shape-kind={shape.kind}
      d={shapeToSvgPath(shape)}
      fill={fill}
      stroke={shape.color}
      strokeWidth={shape.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      onClick={onSelect ? () => onSelect(shape.id) : undefined}
    />
  )
}

/**
 * Precision `1200x760` Euclidean Art Studio SVG Canvas (`preserveAspectRatio="xMidYMid meet"`).
 * - Coalesced pointer events with <= 1 `requestAnimationFrame` draft path update per frame (60fps).
 * - Ramer-Douglas-Peucker point decimation (`<= 400` integer points) + Bezier midpoint smoothing.
 * - Sole keyboard owner (`M6`) on active single Art pages using capture-phase interception.
 */
export function ArtStudioCanvas({
  pageId,
  active = false,
  readOnly = false,
  compact = false,
  svgRef: externalSvgRef,
}: ArtStudioCanvasProps) {
  const uid = useId().replace(/:/g, '')
  const internalSvgRef = useRef<SVGSVGElement | null>(null)
  const page = useEditor((s) => s.score.bookPages.find((p) => p.id === pageId))
  const art = useArtStudio()
  const playing = usePlayback((p) => p.playing)

  // Live stroke / shape refs for zero-rerender 60fps drawing
  const draftPathRef = useRef<SVGPathElement | null>(null)
  const draftCircleRef = useRef<SVGCircleElement | null>(null)
  const draftShapePathRef = useRef<SVGPathElement | null>(null)
  const strokePtsRef = useRef<[number, number][]>([])
  const drawingPointerRef = useRef<number | null>(null)
  const shapeStartRef = useRef<[number, number] | null>(null)
  const shapeEndRef = useRef<[number, number] | null>(null)
  const rafRef = useRef<number | null>(null)
  const erasingRef = useRef<boolean>(false)

  // Live sticker transform preview during drag/scale/rotate
  const [stickerPreview, setStickerPreview] = useState<StickerPreview | null>(null)
  const stickerDragRef = useRef<{
    kind: StickerDragKind
    pointerId: number
    sticker: BookSticker
    startPt: [number, number]
    startDist: number
    latest: StickerPreview
  } | null>(null)

  const setSvgRefs = useCallback(
    (el: SVGSVGElement | null) => {
      internalSvgRef.current = el
      if (externalSvgRef) {
        ;(externalSvgRef as { current: SVGSVGElement | null }).current = el
      }
    },
    [externalSvgRef],
  )

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  useEffect(() => () => cancelRaf(), [cancelRaf])

  // Clear live SVG draft elements
  const clearDraftDom = useCallback(() => {
    if (draftPathRef.current) draftPathRef.current.setAttribute('d', '')
    if (draftShapePathRef.current) draftShapePathRef.current.setAttribute('d', '')
    if (draftCircleRef.current) {
      draftCircleRef.current.setAttribute('r', '0')
      draftCircleRef.current.setAttribute('visibility', 'hidden')
    }
  }, [])

  // ---- M6: Single Keyboard Owner on active single Art page ----
  useEffect(() => {
    if (!active || readOnly) return
    let lastPointer = Number.NEGATIVE_INFINITY
    let lastPointerTarget: EventTarget | null = null
    let pointerFocused: EventTarget | null = null
    const onPointer = (e: PointerEvent) => {
      lastPointer = performance.now()
      lastPointerTarget = e.target
    }
    const onFocus = (e: FocusEvent) => {
      const target = e.target as Node | null
      const ptr = lastPointerTarget as Node | null
      const sameControl =
        target !== null && ptr !== null && (target === ptr || target.contains(ptr))
      pointerFocused = performance.now() - lastPointer < 800 && sameControl ? e.target : null
    }

    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return
      if (isTypingTarget(e.target) || e.altKey) return
      if (keyBelongsToTarget(e.target, e.key, pointerFocused === e.target)) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key

      if (mod) {
        if (k === 'z' || k === 'Z') {
          e.preventDefault()
          e.stopImmediatePropagation()
          if (e.shiftKey) redo()
          else undo()
          return
        }
        if (k === 'y' || k === 'Y') {
          e.preventDefault()
          e.stopImmediatePropagation()
          redo()
          return
        }
        return
      }

      if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault()
        e.stopImmediatePropagation()
        const sel = getArtStudio().selection
        if (!sel) return
        const score = getEditor().score
        if (sel.kind === 'sticker') {
          const res = removeBookSticker(score, pageId, sel.id)
          if (res.ok) commit(res.score)
        } else if (sel.kind === 'shape') {
          const res = removeBookShape(score, pageId, sel.id)
          if (res.ok) commit(res.score)
        }
        setArtSelection(null)
        return
      }

      if (k === ' ' || e.code === 'Space') {
        e.preventDefault()
        e.stopImmediatePropagation()
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        togglePlay()
        return
      }

      if (k === 'Escape') {
        if (getArtStudio().selection !== null) {
          e.preventDefault()
          e.stopImmediatePropagation()
          setArtSelection(null)
        }
        return
      }

      // Suppress music-sheet shortcuts (`1..7`, `0`, `R`, `.`, arrows, `F`, `PageUp/Down`) from leaking
      const digit = /^Digit([0-9])$/.exec(e.code)?.[1]
      if (
        digit !== undefined ||
        k === 'ArrowLeft' ||
        k === 'ArrowRight' ||
        k === 'ArrowUp' ||
        k === 'ArrowDown' ||
        k === 'r' ||
        k === 'R' ||
        k === '.' ||
        k === 'f' ||
        k === 'F' ||
        k === 'PageUp' ||
        k === 'PageDown'
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    }

    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('focusin', onFocus, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('focusin', onFocus, true)
    }
  }, [active, readOnly, pageId])

  const eraseAtPoint = useCallback(
    (pt: [number, number]) => {
      const curScore = getEditor().score
      const curPage = curScore.bookPages.find((p) => p.id === pageId)
      if (!curPage) return
      // Erase topmost hit stroke or shape
      for (let i = curPage.shapes.length - 1; i >= 0; i--) {
        const sh = curPage.shapes[i]
        if (sh && hitTestShape(sh, pt[0], pt[1], 14)) {
          const res = removeBookShape(curScore, pageId, sh.id)
          if (res.ok) commit(res.score)
          return
        }
      }
      for (let i = curPage.strokes.length - 1; i >= 0; i--) {
        const st = curPage.strokes[i]
        if (st && hitTestStroke(st, pt[0], pt[1], 14)) {
          const res = removeBookStroke(curScore, pageId, st.id)
          if (res.ok) commit(res.score)
          return
        }
      }
    },
    [pageId],
  )

  const scheduleDraftFlush = useCallback(() => {
    if (rafRef.current !== null) return
    const flush = () => {
      rafRef.current = null
      const curArt = getArtStudio()
      if (drawingPointerRef.current !== null && strokePtsRef.current.length > 0) {
        const el = draftPathRef.current
        if (el) {
          el.setAttribute('d', pointsToSmoothPath(strokePtsRef.current))
          el.setAttribute('stroke', curArt.color)
          el.setAttribute('stroke-width', String(curArt.width))
          el.setAttribute(
            'opacity',
            curArt.brush === 'watercolor' ? '0.52' : curArt.brush === 'crayon' ? '0.84' : '0.94',
          )
        }
      } else if (shapeStartRef.current && shapeEndRef.current) {
        const norm = normalizeShapeCoords(
          curArt.shapeKind,
          shapeStartRef.current[0],
          shapeStartRef.current[1],
          shapeEndRef.current[0],
          shapeEndRef.current[1],
        )
        const strokeW = Math.min(20, curArt.width)
        const fill = curArt.shapeKind === 'line' ? 'none' : (curArt.fillColor ?? 'none')
        if (curArt.shapeKind === 'circle' && draftCircleRef.current) {
          const geom = circleGeometry(norm)
          draftCircleRef.current.setAttribute('cx', String(geom.cx))
          draftCircleRef.current.setAttribute('cy', String(geom.cy))
          draftCircleRef.current.setAttribute('r', String(Math.max(1, geom.r)))
          draftCircleRef.current.setAttribute('stroke', curArt.color)
          draftCircleRef.current.setAttribute('stroke-width', String(strokeW))
          draftCircleRef.current.setAttribute('fill', fill)
          draftCircleRef.current.setAttribute('visibility', 'visible')
          if (draftShapePathRef.current) draftShapePathRef.current.setAttribute('d', '')
        } else if (draftShapePathRef.current) {
          if (draftCircleRef.current) draftCircleRef.current.setAttribute('visibility', 'hidden')
          draftShapePathRef.current.setAttribute(
            'd',
            shapeToSvgPath({ kind: curArt.shapeKind, ...norm }),
          )
          draftShapePathRef.current.setAttribute('stroke', curArt.color)
          draftShapePathRef.current.setAttribute('stroke-width', String(strokeW))
          draftShapePathRef.current.setAttribute('fill', fill)
        }
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      rafRef.current = requestAnimationFrame(flush)
    } else {
      flush()
    }
  }, [])

  const handleCanvasPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (readOnly || e.button !== 0) return
    const svg = internalSvgRef.current
    if (!svg) return
    // Let sticker / handle targets handle their own pointerdown
    const target = e.target as Element | null
    if (target?.closest('[data-art-sticker], [data-art-handle], [data-art-selection-box]')) return

    const pt = clampArtPoint(...clientToSvgPoint(svg, e.clientX, e.clientY), false)
    const curArt = getArtStudio()

    if (curArt.mode === 'select') {
      // Check if clicking a shape to select it
      const curPage = getEditor().score.bookPages.find((p) => p.id === pageId)
      if (curPage) {
        for (let i = curPage.shapes.length - 1; i >= 0; i--) {
          const sh = curPage.shapes[i]
          if (sh && hitTestShape(sh, pt[0], pt[1], 10)) {
            setArtSelection({ kind: 'shape', id: sh.id })
            return
          }
        }
      }
      setArtSelection(null)
      return
    }

    if (curArt.mode === 'eraser') {
      setArtSelection(null)
      erasingRef.current = true
      svg.setPointerCapture?.(e.pointerId)
      eraseAtPoint(pt)
      return
    }

    if (curArt.mode === 'sticker') {
      const id = nextArtItemId('sk')
      const res = addBookSticker(getEditor().score, pageId, {
        id,
        kind: curArt.stickerKind,
        x: pt[0],
        y: pt[1],
        scale: 1,
        rot: 0,
      })
      if (!res.ok) {
        if (res.reason === 'limit') showToast('Trang vẽ đã đủ hình dán rồi!', 2200)
        return
      }
      commit(res.score)
      setArtState({ mode: 'select' })
      setArtSelection({ kind: 'sticker', id })
      return
    }

    if (curArt.mode === 'shape') {
      setArtSelection(null)
      drawingPointerRef.current = null
      shapeStartRef.current = pt
      shapeEndRef.current = pt
      svg.setPointerCapture?.(e.pointerId)
      scheduleDraftFlush()
      return
    }

    // Brush drawing mode
    setArtSelection(null)
    shapeStartRef.current = null
    shapeEndRef.current = null
    drawingPointerRef.current = e.pointerId
    strokePtsRef.current = [pt]
    svg.setPointerCapture?.(e.pointerId)
    scheduleDraftFlush()
  }

  const handleCanvasPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (readOnly) return
    const svg = internalSvgRef.current
    if (!svg) return

    // Active sticker drag/scale/rotate
    const drag = stickerDragRef.current
    if (drag && drag.pointerId === e.pointerId) {
      const pt = clientToSvgPoint(svg, e.clientX, e.clientY)
      let next: StickerPreview = drag.latest
      if (drag.kind === 'move') {
        const dx = pt[0] - drag.startPt[0]
        const dy = pt[1] - drag.startPt[1]
        const [nx, ny] = clampArtPoint(drag.sticker.x + dx, drag.sticker.y + dy, true)
        next = { ...drag.latest, x: nx, y: ny }
      } else if (drag.kind === 'scale') {
        const dist = Math.max(12, Math.hypot(pt[0] - drag.sticker.x, pt[1] - drag.sticker.y))
        const ratio = dist / Math.max(12, drag.startDist)
        const scale =
          Math.round(
            clamp(drag.sticker.scale * ratio, MIN_DECOR_STICKER_SCALE, MAX_DECOR_STICKER_SCALE) *
              100,
          ) / 100
        next = { ...drag.latest, scale }
      } else if (drag.kind === 'rotate') {
        const deg =
          (Math.atan2(pt[1] - drag.sticker.y, pt[0] - drag.sticker.x) * 180) / Math.PI + 90
        const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180
        const rot = Math.round(clamp(wrapped, MIN_DECOR_STICKER_ROT, MAX_DECOR_STICKER_ROT))
        next = { ...drag.latest, rot }
      }
      drag.latest = next
      setStickerPreview(next)
      return
    }

    if (erasingRef.current) {
      const pt = clampArtPoint(...clientToSvgPoint(svg, e.clientX, e.clientY), false)
      eraseAtPoint(pt)
      return
    }

    if (shapeStartRef.current) {
      shapeEndRef.current = clampArtPoint(...clientToSvgPoint(svg, e.clientX, e.clientY), false)
      scheduleDraftFlush()
      return
    }

    if (drawingPointerRef.current === e.pointerId) {
      const native = e.nativeEvent as PointerEvent
      const coalesced =
        typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : null
      const events = coalesced && coalesced.length > 0 ? coalesced : [native]
      for (const ev of events) {
        const p = clampArtPoint(...clientToSvgPoint(svg, ev.clientX, ev.clientY), true)
        const prev = strokePtsRef.current[strokePtsRef.current.length - 1]
        if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= 2) {
          strokePtsRef.current.push(p)
        }
      }
      scheduleDraftFlush()
    }
  }

  const finishPointer = (e: ReactPointerEvent<SVGSVGElement>) => {
    const svg = internalSvgRef.current

    // Finish sticker transform
    const drag = stickerDragRef.current
    if (drag && drag.pointerId === e.pointerId) {
      stickerDragRef.current = null
      svg?.releasePointerCapture?.(e.pointerId)
      const latest = drag.latest
      setStickerPreview(null)
      if (
        latest.x !== drag.sticker.x ||
        latest.y !== drag.sticker.y ||
        latest.scale !== drag.sticker.scale ||
        latest.rot !== drag.sticker.rot
      ) {
        const res = updateBookSticker(getEditor().score, pageId, drag.sticker.id, {
          x: latest.x,
          y: latest.y,
          scale: latest.scale,
          rot: latest.rot,
        })
        if (res.ok) commit(res.score)
      }
      return
    }

    if (erasingRef.current) {
      erasingRef.current = false
      svg?.releasePointerCapture?.(e.pointerId)
      return
    }

    // Finish geometric shape
    if (shapeStartRef.current) {
      cancelRaf()
      const start = shapeStartRef.current
      const rawEnd = shapeEndRef.current ?? start
      shapeStartRef.current = null
      shapeEndRef.current = null
      clearDraftDom()
      svg?.releasePointerCapture?.(e.pointerId)

      const curArt = getArtStudio()
      const dragDist = Math.hypot(rawEnd[0] - start[0], rawEnd[1] - start[1])
      const [sx1, sy1, sx2, sy2] =
        dragDist < 8
          ? [start[0] - 60, start[1] - 60, start[0] + 60, start[1] + 60]
          : [start[0], start[1], rawEnd[0], rawEnd[1]]
      const norm = normalizeShapeCoords(curArt.shapeKind, sx1, sy1, sx2, sy2)
      const id = nextArtItemId('sh')
      const shape: BookShape = {
        id,
        kind: curArt.shapeKind,
        ...norm,
        color: curArt.color,
        width: Math.min(20, curArt.width),
        ...(curArt.shapeKind !== 'line' && curArt.fillColor ? { fill: curArt.fillColor } : {}),
      }
      const res = addBookShape(getEditor().score, pageId, shape)
      if (!res.ok) {
        if (res.reason === 'limit') showToast('Trang vẽ đã đủ hình rồi!', 2200)
        return
      }
      commit(res.score)
      return
    }

    // Finish brush stroke
    if (drawingPointerRef.current === e.pointerId) {
      cancelRaf()
      drawingPointerRef.current = null
      const raw = strokePtsRef.current
      strokePtsRef.current = []
      clearDraftDom()
      svg?.releasePointerCapture?.(e.pointerId)
      if (raw.length === 0) return

      const decimated = decimatePoints(raw, 1.8, MAX_BOOK_POINTS_PER_STROKE)
      if (decimated.length === 0) return
      const curArt = getArtStudio()
      const res = addBookStroke(getEditor().score, pageId, {
        id: nextArtItemId('st'),
        brush: curArt.brush,
        color: curArt.color,
        width: curArt.width,
        points: decimated,
      })
      if (!res.ok) {
        if (res.reason === 'limit') showToast('Trang vẽ đã đủ nét rồi!', 2400)
        return
      }
      commit(res.score)
    }
  }

  const startStickerDrag = (
    e: ReactPointerEvent<SVGElement>,
    sticker: BookSticker,
    kind: StickerDragKind,
  ) => {
    if (readOnly || e.button !== 0) return
    e.stopPropagation()
    const svg = internalSvgRef.current
    if (!svg) return
    const pt = clientToSvgPoint(svg, e.clientX, e.clientY)
    setArtSelection({ kind: 'sticker', id: sticker.id })
    const latest: StickerPreview = {
      id: sticker.id,
      x: sticker.x,
      y: sticker.y,
      scale: sticker.scale,
      rot: sticker.rot,
      flipX: sticker.flipX,
    }
    stickerDragRef.current = {
      kind,
      pointerId: e.pointerId,
      sticker,
      startPt: pt,
      startDist: Math.max(12, Math.hypot(pt[0] - sticker.x, pt[1] - sticker.y)),
      latest,
    }
    setStickerPreview(latest)
    svg.setPointerCapture?.(e.pointerId)
  }

  const handleFlipSticker = (sticker: BookSticker) => {
    const res = updateBookSticker(getEditor().score, pageId, sticker.id, {
      flipX: !sticker.flipX,
    })
    if (res.ok) commit(res.score)
  }

  const handleDeleteSticker = (stickerId: string) => {
    const res = removeBookSticker(getEditor().score, pageId, stickerId)
    if (res.ok) commit(res.score)
    setArtSelection(null)
  }

  const handleDeleteShape = (shapeId: string) => {
    const res = removeBookShape(getEditor().score, pageId, shapeId)
    if (res.ok) commit(res.score)
    setArtSelection(null)
  }

  if (!page) return null

  const selectedSticker =
    !readOnly && art.selection?.kind === 'sticker'
      ? (page.stickers.find((s) => s.id === art.selection?.id) ?? null)
      : null
  const selectedShape =
    !readOnly && art.selection?.kind === 'shape'
      ? (page.shapes.find((s) => s.id === art.selection?.id) ?? null)
      : null

  const activeStickerView =
    selectedSticker && stickerPreview && stickerPreview.id === selectedSticker.id
      ? { ...selectedSticker, ...stickerPreview }
      : selectedSticker

  const dotPatternId = `art-dots-${uid}`
  const cursorMode = readOnly ? 'readonly' : art.mode

  return (
    <div
      className="art-canvas-shell"
      data-art-canvas={pageId}
      data-compact={compact ? 'true' : 'false'}
      data-readonly={readOnly ? 'true' : 'false'}
      data-mode={cursorMode}
    >
      <div className="art-canvas-paper">
        <svg
          ref={setSvgRefs}
          className="art-svg"
          data-art-svg={pageId}
          data-backdrop={page.backdrop}
          viewBox={ART_VIEWBOX}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={page.title || 'Trang vẽ sáng tạo'}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
        >
          <defs>
            <pattern id={dotPatternId} width="32" height="32" patternUnits="userSpaceOnUse">
              <circle cx="16" cy="16" r="2.2" fill="#d3c2a4" opacity="0.72" />
            </pattern>
          </defs>

          {/* 1. Backdrop Layer (100% offline bundled .webp or vector) */}
          <rect x={0} y={0} width={BOOK_PAGE_WIDTH} height={BOOK_PAGE_HEIGHT} fill="#fffdf6" />
          {page.backdrop === 'floral-frame' && (
            <image
              href={ART.v9FloralFrame}
              x={0}
              y={0}
              width={BOOK_PAGE_WIDTH}
              height={BOOK_PAGE_HEIGHT}
              preserveAspectRatio="xMidYMid slice"
            />
          )}
          {page.backdrop === 'meadow' && (
            <image
              href={ART.v9Meadow}
              x={0}
              y={0}
              width={BOOK_PAGE_WIDTH}
              height={BOOK_PAGE_HEIGHT}
              preserveAspectRatio="xMidYMid slice"
              opacity={0.34}
            />
          )}
          {page.backdrop === 'festival' && (
            <image
              href={ART.v9FestivalStage}
              x={0}
              y={0}
              width={BOOK_PAGE_WIDTH}
              height={BOOK_PAGE_HEIGHT}
              preserveAspectRatio="xMidYMid slice"
              opacity={0.3}
            />
          )}
          {page.backdrop === 'dotted' && (
            <rect
              x={0}
              y={0}
              width={BOOK_PAGE_WIDTH}
              height={BOOK_PAGE_HEIGHT}
              fill={`url(#${dotPatternId})`}
            />
          )}

          {/* 2. Committed Strokes */}
          <g className="art-layer-strokes">
            {page.strokes.map((st) => (
              <StrokeElement key={st.id} stroke={st} />
            ))}
          </g>

          {/* 3. Committed Geometric Shapes */}
          <g className="art-layer-shapes">
            {page.shapes.map((sh) => (
              <ShapeElement
                key={sh.id}
                shape={sh}
                onSelect={
                  !readOnly && art.mode === 'select'
                    ? (id) => setArtSelection({ kind: 'shape', id })
                    : undefined
                }
              />
            ))}
          </g>

          {/* 4. Live 60fps Draft Stroke & Shape Overlay */}
          {!readOnly && (
            <g className="art-layer-draft" pointerEvents="none">
              <path
                ref={draftPathRef}
                d=""
                fill="none"
                stroke={art.color}
                strokeWidth={art.width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                ref={draftCircleRef}
                cx={0}
                cy={0}
                r={0}
                visibility="hidden"
                fill="none"
                stroke={art.color}
                strokeWidth={Math.min(20, art.width)}
                strokeDasharray="8 6"
              />
              <path
                ref={draftShapePathRef}
                d=""
                fill="none"
                stroke={art.color}
                strokeWidth={Math.min(20, art.width)}
                strokeDasharray="8 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* 5. Committed Stickers */}
          <g className="art-layer-stickers">
            {page.stickers.map((s) => {
              const view =
                stickerPreview && stickerPreview.id === s.id ? { ...s, ...stickerPreview } : s
              const sx = view.flipX ? -view.scale : view.scale
              return (
                <g
                  key={s.id}
                  data-art-sticker={s.id}
                  data-sticker-kind={s.kind}
                  data-flip-x={view.flipX ? 'true' : 'false'}
                  className="art-sticker-node"
                  transform={`translate(${view.x}, ${view.y}) rotate(${view.rot}) scale(${sx}, ${view.scale})`}
                  onPointerDown={
                    readOnly
                      ? undefined
                      : (e) => {
                          if (getArtStudio().mode === 'eraser') {
                            e.stopPropagation()
                            handleDeleteSticker(s.id)
                            return
                          }
                          startStickerDrag(e, s, 'move')
                        }
                  }
                >
                  <image
                    href={ART.stickers[s.kind]}
                    x={-STICKER_HALF}
                    y={-STICKER_HALF}
                    width={STICKER_HALF * 2}
                    height={STICKER_HALF * 2}
                    preserveAspectRatio="xMidYMid meet"
                  />
                </g>
              )
            })}
          </g>

          {/* 6. Selected Sticker Handles (Drag Body + Scale + Rotate + FlipX + Delete) */}
          {selectedSticker && activeStickerView && !readOnly && (
            <g
              className="art-selection-group"
              data-art-selection-box={activeStickerView.id}
              transform={`translate(${activeStickerView.x}, ${activeStickerView.y}) rotate(${activeStickerView.rot})`}
            >
              {(() => {
                const half = Math.round(STICKER_HALF * activeStickerView.scale + 10)
                return (
                  <>
                    <rect
                      x={-half}
                      y={-half}
                      width={half * 2}
                      height={half * 2}
                      rx={14}
                      fill="transparent"
                      stroke="#0284c7"
                      strokeWidth={2.5}
                      strokeDasharray="8 6"
                      className="art-sel-body"
                      onPointerDown={(e) => startStickerDrag(e, selectedSticker, 'move')}
                    />
                    {/* Top Rotate Stem + Handle */}
                    <line
                      x1={0}
                      y1={-half}
                      x2={0}
                      y2={-half - 34}
                      stroke="#0284c7"
                      strokeWidth={2.2}
                    />
                    <g
                      className="art-handle art-handle-rotate"
                      data-art-handle="rotate"
                      role="button"
                      aria-label="Xoay hình dán"
                      transform={`translate(0, ${-half - 38})`}
                      onPointerDown={(e) => startStickerDrag(e, selectedSticker, 'rotate')}
                    >
                      <circle r={16} fill="#ffffff" stroke="#0284c7" strokeWidth={2.5} />
                      <path
                        d="M-5 -2a6 6 0 1 1 2 6.5M-5 -6v4h4"
                        fill="none"
                        stroke="#0369a1"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>

                    {/* Top-Right Delete Handle */}
                    <g
                      className="art-handle art-handle-delete"
                      data-art-handle="delete"
                      role="button"
                      aria-label="Xoá hình dán"
                      transform={`translate(${half}, ${-half})`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteSticker(activeStickerView.id)
                      }}
                    >
                      <circle r={16} fill="#ef4444" stroke="#ffffff" strokeWidth={2.5} />
                      <path
                        d="M-5 -5L5 5M5 -5L-5 5"
                        stroke="#ffffff"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                      />
                    </g>

                    {/* Bottom-Left FlipX Handle */}
                    <g
                      className="art-handle art-handle-flip"
                      data-art-handle="flip"
                      role="button"
                      aria-label="Lật ngang hình dán"
                      transform={`translate(${-half}, ${half})`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleFlipSticker(selectedSticker)
                      }}
                    >
                      <circle r={16} fill="#ffffff" stroke="#7c3aed" strokeWidth={2.5} />
                      <path
                        d="M0 -7v14M-7 0l4 -4v8l-4 -4zM7 0l-4 -4v8l4 -4z"
                        fill="#7c3aed"
                        stroke="#7c3aed"
                        strokeWidth={1.2}
                        strokeLinejoin="round"
                      />
                    </g>

                    {/* Bottom-Right Scale Handle */}
                    <g
                      className="art-handle art-handle-scale"
                      data-art-handle="scale"
                      role="button"
                      aria-label="Phóng to thu nhỏ hình dán"
                      transform={`translate(${half}, ${half})`}
                      onPointerDown={(e) => startStickerDrag(e, selectedSticker, 'scale')}
                    >
                      <circle r={16} fill="#0ea5e9" stroke="#ffffff" strokeWidth={2.5} />
                      <path
                        d="M-5 -5L5 5M1 -5h4v4M-5 1v4h4"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  </>
                )
              })()}
            </g>
          )}

          {/* 7. Selected Shape Box + Delete Handle */}
          {selectedShape && !readOnly && (
            <g className="art-selection-group" data-art-selection-box={selectedShape.id}>
              {(() => {
                const b = shapeBounds(selectedShape)
                const pad = 12
                return (
                  <>
                    <rect
                      x={b.x - pad}
                      y={b.y - pad}
                      width={Math.max(24, b.width + pad * 2)}
                      height={Math.max(24, b.height + pad * 2)}
                      rx={10}
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth={2.5}
                      strokeDasharray="8 6"
                    />
                    <g
                      className="art-handle art-handle-delete"
                      data-art-handle="delete"
                      role="button"
                      aria-label="Xoá hình"
                      transform={`translate(${b.x + b.width + pad}, ${b.y - pad})`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteShape(selectedShape.id)
                      }}
                    >
                      <circle r={15} fill="#ef4444" stroke="#ffffff" strokeWidth={2.5} />
                      <path
                        d="M-5 -5L5 5M5 -5L-5 5"
                        stroke="#ffffff"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                      />
                    </g>
                  </>
                )
              })()}
            </g>
          )}
        </svg>

        {/* Compact song playback preview pill on interactive Art pages */}
        {!readOnly && !compact && (
          <button
            type="button"
            className="art-play-pill"
            data-art-play="true"
            data-playing={playing ? 'true' : 'false'}
            aria-label={playing ? 'Dừng nhạc' : 'Nghe bài nhạc'}
            onClick={togglePlay}
          >
            <PlayMiniSvg playing={playing} />
            <span>{playing ? 'Dừng nhạc' : 'Nghe bài nhạc'}</span>
          </button>
        )}
      </div>
    </div>
  )
}
