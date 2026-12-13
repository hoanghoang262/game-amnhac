import type { DecorSticker, DecorStroke } from '@vonhac/contracts'
import {
  addDecorSticker,
  addDecorStroke,
  removeDecorSticker,
  removeDecorStroke,
  updateDecorSticker,
} from '@vonhac/core'
import {
  type PointerEvent as ReactPointerEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { apply, getEditor, subscribeEditor } from '@/entities/score'
import {
  clampUnit,
  hitTestStroke,
  makeDecorId,
  simplifyStrokePoints,
  strokePointsToPath,
} from './geometry'
import { StickerArt } from './stickers'
import { useDecorTool } from './store'
import './canvas-decor.css'

export interface DecorLayerProps {
  className?: string
}

interface DraftStroke {
  color: string
  width: number
  points: [number, number][]
}

interface StickerDrag {
  id: string
  pointerId: number
  startClientX: number
  startClientY: number
  x: number
  y: number
  moved: boolean
}

const STICKER_BASE_PX = 52

/**
 * Watercolor drawing & sticker overlay layer in normalized `[0, 1]` sheet coordinates.
 * Captures pointer events ONLY when `mode` is `'draw'`, `'erase'`, or `'sticker'`.
 * When `mode === 'off'`, `pointer-events: none` keeps musical staff editing 100% unobstructed.
 */
export function DecorLayer({ className }: DecorLayerProps) {
  const decor = useSyncExternalStore(
    subscribeEditor,
    () => getEditor().score.decor,
    () => getEditor().score.decor,
  )
  const tool = useDecorTool()

  const hostRef = useRef<HTMLDivElement | null>(null)
  const drawPointerIdRef = useRef<number | null>(null)
  const erasePointerIdRef = useRef<number | null>(null)
  const [draft, setDraft] = useState<DraftStroke | null>(null)
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null)
  const [draggingSticker, setDraggingSticker] = useState<StickerDrag | null>(null)

  const activeStickerId = tool.mode === 'sticker' ? selectedStickerId : null

  const normalizedPoint = (e: ReactPointerEvent<HTMLElement>): [number, number] | null => {
    const el = hostRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    return [
      clampUnit((e.clientX - rect.left) / rect.width),
      clampUnit((e.clientY - rect.top) / rect.height),
    ]
  }

  const eraseAt = (x: number, y: number): void => {
    const strokes = getEditor().score.decor.strokes
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i]
      if (s && hitTestStroke(s, x, y)) {
        apply(removeDecorStroke(getEditor().score, s.id))
        return
      }
    }
  }

  const commitDraft = (current: DraftStroke | null): void => {
    if (!current || current.points.length === 0) return
    const simplified = simplifyStrokePoints(current.points)
    if (simplified.length === 0) return
    const existingIds = getEditor().score.decor.strokes.map((s) => s.id)
    const stroke: DecorStroke = {
      id: makeDecorId('st', existingIds),
      color: current.color,
      width: current.width,
      points: simplified,
    }
    apply(addDecorStroke(getEditor().score, stroke))
  }

  const handleHostPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (tool.mode === 'off') return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    const pt = normalizedPoint(e)
    if (!pt) return

    if (tool.mode === 'draw') {
      e.preventDefault()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      drawPointerIdRef.current = e.pointerId
      setDraft({ color: tool.color, width: tool.width, points: [pt] })
      return
    }

    if (tool.mode === 'erase') {
      e.preventDefault()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      erasePointerIdRef.current = e.pointerId
      eraseAt(pt[0], pt[1])
      return
    }

    if (tool.mode === 'sticker') {
      e.preventDefault()
      const existingIds = getEditor().score.decor.stickers.map((s) => s.id)
      const sticker: DecorSticker = {
        id: makeDecorId('sk', existingIds),
        kind: tool.stickerKind,
        x: pt[0],
        y: pt[1],
        scale: 1,
        rot: 0,
      }
      if (apply(addDecorSticker(getEditor().score, sticker))) {
        setSelectedStickerId(sticker.id)
      }
    }
  }

  const handleHostPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (tool.mode === 'draw' && drawPointerIdRef.current === e.pointerId) {
      const pt = normalizedPoint(e)
      if (!pt) return
      setDraft((prev) => {
        if (!prev) return prev
        const last = prev.points[prev.points.length - 1]
        if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 0.0025) return prev
        return { ...prev, points: [...prev.points, pt] }
      })
      return
    }

    if (tool.mode === 'erase' && erasePointerIdRef.current === e.pointerId) {
      const pt = normalizedPoint(e)
      if (!pt) return
      eraseAt(pt[0], pt[1])
    }
  }

  const handleHostPointerEnd = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (drawPointerIdRef.current === e.pointerId) {
      drawPointerIdRef.current = null
      const finished = draft
      setDraft(null)
      commitDraft(finished)
    }
    if (erasePointerIdRef.current === e.pointerId) {
      erasePointerIdRef.current = null
    }
  }

  const handleStickerPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    sticker: DecorSticker,
  ): void => {
    if (tool.mode !== 'sticker') return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.stopPropagation()
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setSelectedStickerId(sticker.id)
    setDraggingSticker({
      id: sticker.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      x: sticker.x,
      y: sticker.y,
      moved: false,
    })
  }

  const handleStickerPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (!draggingSticker || draggingSticker.pointerId !== e.pointerId) return
    e.stopPropagation()
    const pt = normalizedPoint(e)
    if (!pt) return
    const distPx = Math.hypot(
      e.clientX - draggingSticker.startClientX,
      e.clientY - draggingSticker.startClientY,
    )
    if (!draggingSticker.moved && distPx < 4) return
    setDraggingSticker({ ...draggingSticker, x: pt[0], y: pt[1], moved: true })
  }

  const handleStickerPointerEnd = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (!draggingSticker || draggingSticker.pointerId !== e.pointerId) return
    e.stopPropagation()
    const finished = draggingSticker
    setDraggingSticker(null)
    if (finished.moved) {
      apply(
        updateDecorSticker(getEditor().score, finished.id, {
          x: finished.x,
          y: finished.y,
        }),
      )
    }
  }

  const handleDeleteSticker = (e: ReactPointerEvent<HTMLButtonElement>, id: string): void => {
    e.stopPropagation()
    e.preventDefault()
    apply(removeDecorSticker(getEditor().score, id))
    setSelectedStickerId((cur) => (cur === id ? null : cur))
  }

  return (
    <div
      ref={hostRef}
      className={className ? `cd-layer ${className}` : 'cd-layer'}
      data-decor-mode={tool.mode}
      style={{ pointerEvents: tool.mode === 'off' ? 'none' : 'auto' }}
      onPointerDown={handleHostPointerDown}
      onPointerMove={handleHostPointerMove}
      onPointerUp={handleHostPointerEnd}
      onPointerCancel={handleHostPointerEnd}
    >
      <svg
        className="cd-strokes-svg"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {decor.strokes.map((stroke) => (
          <path
            key={stroke.id}
            className="cd-stroke-path"
            d={strokePointsToPath(stroke.points, 1000, 1000)}
            stroke={stroke.color}
            strokeWidth={stroke.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            opacity={0.72}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {draft && draft.points.length > 0 && (
          <path
            className="cd-stroke-path"
            d={strokePointsToPath(draft.points, 1000, 1000)}
            stroke={draft.color}
            strokeWidth={draft.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            opacity={0.72}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      <div className="cd-stickers-host">
        {decor.stickers.map((sticker) => {
          const isDragging = draggingSticker?.id === sticker.id
          const x = isDragging ? draggingSticker.x : sticker.x
          const y = isDragging ? draggingSticker.y : sticker.y
          const selected = activeStickerId === sticker.id
          return (
            <div
              key={sticker.id}
              className="cd-sticker-item"
              data-sticker-id={sticker.id}
              data-sticker-kind={sticker.kind}
              data-selected={selected ? 'true' : undefined}
              style={{
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                transform: `translate(-50%, -50%) rotate(${sticker.rot}deg) scale(${sticker.scale})`,
              }}
              onPointerDown={(e) => handleStickerPointerDown(e, sticker)}
              onPointerMove={handleStickerPointerMove}
              onPointerUp={handleStickerPointerEnd}
              onPointerCancel={handleStickerPointerEnd}
            >
              <StickerArt kind={sticker.kind} size={STICKER_BASE_PX} />
              {selected && (
                <button
                  type="button"
                  className="cd-sticker-delete"
                  aria-label="Xoá hình dán"
                  title="Xoá hình dán"
                  onPointerDown={(e) => handleDeleteSticker(e, sticker.id)}
                >
                  ×
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
