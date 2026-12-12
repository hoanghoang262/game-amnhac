/** Shared vocabulary of the stored format: school levels, time signatures, note durations. */

export type LevelId = 1 | 2 | 3
export const LEVEL_IDS: readonly LevelId[] = [1, 2, 3]

export function isLevelId(v: unknown): v is LevelId {
  return v === 1 || v === 2 || v === 3
}

export type TimeSig = '2/4' | '3/4'
export const TIME_SIGS: readonly TimeSig[] = ['2/4', '3/4']

export function isTimeSig(v: unknown): v is TimeSig {
  return v === '2/4' || v === '3/4'
}

/** A tick is an eighth note: eighth = 1, quarter = 2, half = 4. */
export type Ticks = 1 | 2 | 4

export function isTicks(v: unknown): v is Ticks {
  return v === 1 || v === 2 || v === 4
}
