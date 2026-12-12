/** Fixed sizes (in px) of the treble-staff drawing. A "gap" is the distance between two lines. */
export const GAP = 20
export const STEP_PX = GAP / 2
/** Width of one eighth-note tick inside a measure. */
export const TICK_W = 30
export const MEASURE_PAD = 12
export const CLEF_W = 68
export const SIG_W = 40
export const END_PAD = 14
export const SIDE_PAD = 24
export const TOP_PAD = 46
export const BOTTOM_PAD = 40
export const STAFF_H = GAP * 4
export const SYSTEM_H = TOP_PAD + STAFF_H + BOTTOM_PAD
export const STEM_LEN = GAP * 3.4
export const HEAD_RX = GAP * 0.58
export const HEAD_RY = GAP * 0.43
export const HIT_RADIUS = 26

/** y of the bottom line (E4) of system `s`. */
export function bottomLineY(system: number): number {
  return system * SYSTEM_H + TOP_PAD + STAFF_H
}
