import { naturalIndex, naturalMidi, octaveOf } from './pitch'

/**
 * Treble staff mapping. A "step" is one diatonic position: bottom line E4 = 0, each line/space
 * above +1. Lines are steps 0,2,4,6,8 (E4 G4 B4 D5 F5); C4 = -2 (ledger line below); G5 = 9.
 * Only natural pitches have a step (the notebook never writes sharps/flats).
 */

const E4_DIATONIC = 4 * 7 + 2

function diatonic(midi: number): number | null {
  const i = naturalIndex(midi)
  return i === null ? null : octaveOf(midi) * 7 + i
}

/** Staff step of a natural pitch, or null for a black key. */
export function midiToStep(midi: number): number | null {
  const d = diatonic(midi)
  return d === null ? null : d - E4_DIATONIC
}

/** Natural pitch at a staff step. */
export function stepToMidi(step: number): number {
  const d = step + E4_DIATONIC
  const octave = Math.floor(d / 7)
  return naturalMidi(((d % 7) + 7) % 7, octave)
}

export const BOTTOM_LINE_STEP = 0
export const TOP_LINE_STEP = 8

/** Steps (even numbers) of the ledger lines a note at `step` needs, ordered from the staff outward. */
export function ledgerSteps(step: number): number[] {
  const out: number[] = []
  if (step <= -2) for (let s = -2; s >= step; s -= 2) out.push(s)
  else if (step >= 10) for (let s = 10; s <= step; s += 2) out.push(s)
  return out
}

/** Stems go down from the middle line (B4, step 4) upward. */
export function stemUp(step: number): boolean {
  return step < 4
}

export interface StaffGeometry {
  /** y of the bottom line (E4). */
  bottomLineY: number
  /** Distance between two neighbouring lines. A step is half of this. */
  lineGap: number
}

export function stepToY(step: number, g: StaffGeometry): number {
  return g.bottomLineY - (step * g.lineGap) / 2
}

export function yToStep(y: number, g: StaffGeometry): number {
  return Math.round(((g.bottomLineY - y) * 2) / g.lineGap)
}

/** Nearest writable natural pitch for a y coordinate, clamped to [range.min, range.max]. */
export function yToMidi(y: number, g: StaffGeometry, range: { min: number; max: number }): number {
  const lo = firstNaturalStep(range.min, 1)
  const hi = firstNaturalStep(range.max, -1)
  const step = Math.max(lo, Math.min(hi, yToStep(y, g)))
  return stepToMidi(step)
}

function firstNaturalStep(midi: number, dir: 1 | -1): number {
  let m = midi
  while (midiToStep(m) === null) m += dir
  return midiToStep(m) as number
}
