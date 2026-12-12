import { useSyncExternalStore } from 'react'

/** Gentle "no" feedback state for refused edits: a wiggling measure and a glowing missing piece. */
let counter = 0
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

let wiggle: { measure: number; nonce: number } | null = null

/** Shake one measure (or bead group) to say "no room here". */
export function wiggleMeasure(measure: number): void {
  counter += 1
  wiggle = { measure, nonce: counter }
  emit()
}

export function useWiggle(): { measure: number; nonce: number } | null {
  return useSyncExternalStore(subscribe, () => wiggle)
}

/** A building piece that should glow and wiggle in the tray ("what is missing?"). */
export type HintPiece = 'row' | 'clef' | 'sig' | 'end'
let hint: { piece: HintPiece; nonce: number } | null = null
let hintTimer: ReturnType<typeof setTimeout> | undefined

export function hintPiece(piece: HintPiece, ms = 2600): void {
  counter += 1
  hint = { piece, nonce: counter }
  clearTimeout(hintTimer)
  hintTimer = setTimeout(() => {
    hint = null
    emit()
  }, ms)
  emit()
}

export function useHint(): { piece: HintPiece; nonce: number } | null {
  return useSyncExternalStore(subscribe, () => hint)
}
