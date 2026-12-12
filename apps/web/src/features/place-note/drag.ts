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

/** What is dragged: a melody value (note/rest) or a percussion instrument (onto a rhythm row). */
export type DragKind = { kind: 'value' } | { kind: 'perc'; id: string }

const targets = new Set<DropTarget>()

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
  const sx = e.clientX
  const sy = e.clientY
  const id = e.pointerId
  let el: HTMLElement | null = null
  let dragging = false
  let over: DropTarget | null = null

  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return
    if (!dragging) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < THRESHOLD) return
      dragging = true
      onDragStart?.()
      el = ghost()
      el.classList.add('drag-ghost')
      document.body.appendChild(el)
      document.body.dataset.dragging = 'true'
    }
    ev.preventDefault()
    if (el) el.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`
    let hit: DropTarget | null = null
    for (const t of targets) if (t.hover(ev.clientX, ev.clientY, kind)) hit = t
    if (over && over !== hit) over.leave()
    over = hit
    if (el) el.dataset.over = hit ? 'true' : 'false'
  }
  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
    el?.remove()
    delete document.body.dataset.dragging
    if (!dragging) {
      if (ev.type === 'pointerup') onTap()
      return
    }
    for (const t of targets) t.leave()
    if (ev.type === 'pointerup') {
      for (const t of targets) if (t.drop(ev.clientX, ev.clientY, kind)) break
    }
  }
  window.addEventListener('pointermove', move, { passive: false })
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
}
