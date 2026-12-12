import type { PieceKind } from '@vonhac/core'
import { useSyncExternalStore } from 'react'

/** What is being dragged: a palette item, or a note/bead already on the page. */
export type DragPayload =
  | { kind: 'palette'; index: number }
  | { kind: 'note'; id: string }
  /** A building piece dragged from the pencil-case tray. */
  | { kind: 'tile'; tile: string }
  /** A placed building piece dragged back out (drop on the trash to take it out). */
  | { kind: 'built'; piece: PieceKind; row: number }

export interface DragState {
  payload: DragPayload
  x: number
  y: number
  overTrash: boolean
}

/** A drop handler returns true when it consumed the drop. Coordinates are viewport (client) px. */
export type DropHandler = (payload: DragPayload, x: number, y: number) => boolean

let state: DragState | null = null
const listeners = new Set<() => void>()
const dropHandlers = new Set<DropHandler>()
let trashHandler: ((payload: DragPayload) => void) | null = null

const MOVE_THRESHOLD = 8

function emit() {
  for (const l of listeners) l()
}

function set(next: DragState | null) {
  state = next
  emit()
}

export function useDrag(): DragState | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export function registerDropHandler(h: DropHandler): () => void {
  dropHandlers.add(h)
  return () => dropHandlers.delete(h)
}

export function setTrashHandler(h: ((payload: DragPayload) => void) | null): void {
  trashHandler = h
}

function overTrash(x: number, y: number): boolean {
  return !!document.elementFromPoint(x, y)?.closest('[data-trash]')
}

/**
 * Start tracking a press. If the pointer moves more than a few px it becomes a drag (ghost, drop on
 * release); otherwise `onTap` runs on release. Works with mouse, touch and pen.
 */
export function beginPress(
  e: { clientX: number; clientY: number; pointerId: number; button?: number },
  payload: DragPayload,
  onTap: () => void,
): void {
  if (e.button !== undefined && e.button > 0) return
  const id = e.pointerId
  const sx = e.clientX
  const sy = e.clientY
  let dragging = false

  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return
    if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOVE_THRESHOLD) return
    dragging = true
    set({ payload, x: ev.clientX, y: ev.clientY, overTrash: overTrash(ev.clientX, ev.clientY) })
  }
  const end = (ev: PointerEvent, cancelled: boolean) => {
    if (ev.pointerId !== id) return
    cleanup()
    if (cancelled) {
      set(null)
      return
    }
    if (!dragging) {
      onTap()
      return
    }
    const x = ev.clientX
    const y = ev.clientY
    set(null)
    if (overTrash(x, y)) {
      trashHandler?.(payload)
      return
    }
    for (const h of dropHandlers) if (h(payload, x, y)) break
  }
  const up = (ev: PointerEvent) => end(ev, false)
  const cancel = (ev: PointerEvent) => end(ev, true)
  const cleanup = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
}

/** True while a drag is in progress (for cursors and hiding the dragged original). */
export function isDragging(): boolean {
  return state !== null
}
