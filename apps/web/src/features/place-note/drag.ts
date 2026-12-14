/**
 * Drag a value from the dock onto the score (mouse, touch, pen). A press that does not move 8 px is
 * a tap (the caller picks the value instead). While dragging, a ghost follows the pointer
 * (transform only) and the registered drop target (the score view) shows where it would land.
 */

export interface DropTarget {
  /** The pointer is at (x, y) client px during a drag; return whether a drop there would place. */
  hover(x: number, y: number, kind: DragKind): boolean
  /** Drop at (x, y); return whether something was placed. */
  drop(x: number, y: number, kind: DragKind): boolean
  leave(): void
}

/** Jigsaw sheet-assembly pieces that can be dragged from the dock onto a blank sheet. */
export type JigsawPieceKind = 'staff' | 'clef' | 'timesig' | 'barline' | 'endbar'

/**
 * What is dragged from the dock onto the score: a melody value (note/rest), a jigsaw piece
 * (staff/clef/timesig/barline/endbar), a melodic instrument track, or a percussion instrument.
 */
export type DragKind =
  | { kind: 'value' }
  | { kind: 'piece'; piece: JigsawPieceKind; sig?: '2/4' | '3/4' | '4/4' }
  | { kind: 'melody'; instrument: 'piano' | 'sao' | 'xylophone' | 'dan-bau' }
  | { kind: 'perc'; id: string }
  | { kind: 'modifier'; modifier: 'dot' | 'tie' }
  | { kind: 'accidental'; accidental: 'sharp' | 'flat' | 'natural' }

const targets = new Set<DropTarget>()
const dragKindListeners = new Set<(kind: DragKind | null) => void>()
let currentDragKind: DragKind | null = null

function emitDragKind(kind: DragKind | null): void {
  if (currentDragKind === kind) return
  currentDragKind = kind
  for (const fn of dragKindListeners) fn(kind)
}

export function subscribeDragKind(fn: (kind: DragKind | null) => void): () => void {
  dragKindListeners.add(fn)
  return () => dragKindListeners.delete(fn)
}

export function registerDropTarget(t: DropTarget): () => void {
  targets.add(t)
  return () => targets.delete(t)
}

const THRESHOLD = 8

/**
 * Start tracking a press on a dock chip. `onTap` runs when the press ends without a drag; `ghost`
 * builds the element that follows the pointer (it is removed afterwards).
 */
export function beginDockPress(
  e: PointerEvent,
  kind: DragKind,
  ghost: () => HTMLElement,
  onTap: () => void,
  onDragStart?: () => void,
): void {
  if (e.button !== 0) return
  if (e.pointerType === 'touch') e.preventDefault()
  const sx = e.clientX
  const sy = e.clientY
  const id = e.pointerId
  const capturedEl = e.currentTarget instanceof Element ? e.currentTarget : null
  if (capturedEl) {
    try {
      capturedEl.setPointerCapture(id)
    } catch {
      /* synthetic events or detached targets may refuse pointer capture */
    }
  }
  let el: HTMLElement | null = null
  let dragging = false
  let finished = false
  let over: DropTarget | null = null

  const positionGhost = (x: number, y: number) => {
    if (el) el.style.transform = `translate3d(${x}px, ${y}px, 0)`
  }

  const cleanup = () => {
    if (finished) return
    finished = true
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
    window.removeEventListener('blur', cancel)
    if (capturedEl) {
      try {
        if (capturedEl.hasPointerCapture(id)) capturedEl.releasePointerCapture(id)
      } catch {
        /* ignore release errors if target is already detached */
      }
    }
    el?.remove()
    el = null
    delete document.body.dataset.dragging
    emitDragKind(null)
  }

  const move = (ev: PointerEvent) => {
    if (finished || ev.pointerId !== id) return
    if (!dragging) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < THRESHOLD) return
      dragging = true
      onDragStart?.()
      emitDragKind(kind)
      el = ghost()
      el.classList.add('drag-ghost')
      el.style.willChange = 'transform'
      positionGhost(ev.clientX, ev.clientY)
      document.body.appendChild(el)
      document.body.dataset.dragging = 'true'
    }
    ev.preventDefault()
    positionGhost(ev.clientX, ev.clientY)
    let hit: DropTarget | null = null
    for (const t of targets) if (t.hover(ev.clientX, ev.clientY, kind)) hit = t
    if (over && over !== hit) over.leave()
    over = hit
    if (el) el.dataset.over = hit ? 'true' : 'false'
  }
  const end = (ev: PointerEvent) => {
    if (finished || ev.pointerId !== id) return
    const wasDragging = dragging
    cleanup()
    if (!wasDragging) {
      if (ev.type === 'pointerup') onTap()
      return
    }
    for (const t of targets) t.leave()
    over = null
    if (ev.type === 'pointerup') {
      for (const t of targets) if (t.drop(ev.clientX, ev.clientY, kind)) break
    }
  }
  const cancel = () => {
    if (finished) return
    const wasDragging = dragging
    cleanup()
    if (wasDragging) {
      for (const t of targets) t.leave()
      over = null
    }
  }
  window.addEventListener('pointermove', move, { passive: false })
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
  window.addEventListener('blur', cancel)
}
