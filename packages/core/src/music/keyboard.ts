import { MIDI_C4, PIANO_MAX, PIANO_MIN } from './pitch'

/** Computer-keyboard mapping (KeyboardEvent.code) as semitone offsets from the base C. */
const MAP: Record<string, number> = {
  // white keys: home row
  KeyA: 0,
  KeyS: 2,
  KeyD: 4,
  KeyF: 5,
  KeyG: 7,
  KeyH: 9,
  KeyJ: 11,
  KeyK: 12,
  KeyL: 14,
  Semicolon: 16,
  Quote: 17,
  // black keys: row above
  KeyW: 1,
  KeyE: 3,
  KeyT: 6,
  KeyY: 8,
  KeyU: 10,
  KeyO: 13,
  KeyP: 15,
}

export const DEFAULT_BASE = MIDI_C4
export const OCTAVE_DOWN_CODE = 'KeyZ'
export const OCTAVE_UP_CODE = 'KeyX'
/** Base C may move between C3 and C5 (keys then reach at most up to F6, clipped to the piano). */
export const BASE_MIN = PIANO_MIN
export const BASE_MAX = 72

/** MIDI pitch for a key code with the given base C, or null if unmapped / outside the piano. */
export function keyToMidi(code: string, base: number = DEFAULT_BASE): number | null {
  const offset = MAP[code]
  if (offset === undefined) return null
  const midi = base + offset
  return midi >= PIANO_MIN && midi <= PIANO_MAX ? midi : null
}

export function shiftBase(base: number, dir: 1 | -1): number {
  return Math.max(BASE_MIN, Math.min(BASE_MAX, base + dir * 12))
}
