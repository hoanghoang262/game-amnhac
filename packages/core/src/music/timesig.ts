/** Time signatures and durations. A tick is an eighth note: eighth = 1, quarter = 2, half = 4. */
import type { Ticks, TimeSig } from '@vonhac/contracts'

export { isTicks, isTimeSig, TIME_SIGS, type Ticks, type TimeSig } from '@vonhac/contracts'

export const TICKS = {
  eighth: 1,
  quarter: 2,
  half: 4,
} as const satisfies Record<string, Ticks>

export const TICKS_PER_BEAT = 2

/** Capacity of one measure in ticks: 2/4 -> 4, 3/4 -> 6. */
export function measureTicks(sig: TimeSig): number {
  return sig === '2/4' ? 4 : 6
}

export function beatsPerMeasure(sig: TimeSig): number {
  return sig === '2/4' ? 2 : 3
}

export const DURATION_NAMES: Record<Ticks, string> = {
  1: 'Nốt móc đơn',
  2: 'Nốt đen',
  4: 'Nốt trắng',
}

export const REST_NAMES: Record<Ticks, string> = {
  1: 'Dấu lặng móc đơn',
  2: 'Dấu lặng đen',
  4: 'Dấu lặng trắng',
}
