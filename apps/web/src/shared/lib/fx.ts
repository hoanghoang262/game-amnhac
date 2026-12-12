import { noteColor } from '@vonhac/core'
import { useSyncExternalStore } from 'react'

/** Short-lived visual effects: sparkle bursts at a point, a pop-in for the last placed note, confetti. */
export interface Spark {
  id: number
  x: number
  y: number
  color: string
  /** Direction in degrees and distance in px. */
  angle: number
  dist: number
  glyph: string
}

const MAX_SPARKS = 48
let sparks: Spark[] = []
let placed: { id: string; nonce: number } | null = null
let celebration = 0
let counter = 0
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

const GLYPHS = ['♪', '♫', '★', '✦']

/** Burst of small coloured sparkles at viewport point (x, y). Capped so weak PCs stay smooth. */
export function burst(x: number, y: number, color: string, count = 7): void {
  const add: Spark[] = []
  for (let i = 0; i < count; i++) {
    counter += 1
    add.push({
      id: counter,
      x,
      y,
      color,
      angle: (360 / count) * i + Math.random() * 30,
      dist: 28 + Math.random() * 30,
      glyph: GLYPHS[i % GLYPHS.length] as string,
    })
  }
  sparks = [...sparks, ...add].slice(-MAX_SPARKS)
  emit()
  const ids = new Set(add.map((a) => a.id))
  setTimeout(() => {
    sparks = sparks.filter((s) => !ids.has(s.id))
    emit()
  }, 900)
}

/** Sparkles at the on-screen position of a note or bead (found by its DOM marker). */
export function burstAtElement(selector: string, color: string): void {
  requestAnimationFrame(() => {
    const el = document.querySelector(selector)
    if (!el) return
    const r = el.getBoundingClientRect()
    burst(r.left + r.width / 2, r.top + r.height / 2, color)
  })
}

export interface Bloom {
  id: number
  x: number
  y: number
  color: string
}
let blooms: Bloom[] = []

/** A little flower blooming at a point (when a building piece snaps in). */
export function bloom(x: number, y: number, color = '#e5646b'): void {
  counter += 1
  const b = { id: counter, x, y, color }
  blooms = [...blooms, b].slice(-6)
  emit()
  setTimeout(() => {
    blooms = blooms.filter((q) => q.id !== b.id)
    emit()
  }, 1500)
}

/** Sparkles and a flower at the on-screen position of an element (a snapped piece). */
export function bloomAtElement(selector: string, color = '#e5646b'): void {
  requestAnimationFrame(() => {
    const el = document.querySelector(selector)
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    burst(x, y, color, 8)
    bloom(x, y - Math.min(30, r.height / 2), color)
  })
}

export function markPlaced(id: string): void {
  counter += 1
  placed = { id, nonce: counter }
  emit()
}

/** "Hay quá!" confetti at the end of playback. */
export function celebrate(): void {
  celebration += 1
  emit()
}

export const useSparks = () => useSyncExternalStore(subscribe, () => sparks)
export const useLastPlaced = () => useSyncExternalStore(subscribe, () => placed)
export const useCelebration = () => useSyncExternalStore(subscribe, () => celebration)
export const useBlooms = () => useSyncExternalStore(subscribe, () => blooms)

/** Pop-in plus sparkles in the note's colour at its new place. */
export function celebratePlacement(id: string, midi: number | null): void {
  markPlaced(id)
  burstAtElement(
    `.composition [data-note-id="${id}"]`,
    (midi !== null && noteColor(midi)) || '#e53935',
  )
}
