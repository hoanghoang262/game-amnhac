import type { Note } from '../music/note'

/**
 * Pair up consecutive eighth notes that share a beat (start on an even tick, next one directly
 * after). Rests break a pair. Returns the ids of each beamed pair.
 */
export function beamPairs(measure: readonly Note[]): [string, string][] {
  const pairs: [string, string][] = []
  let tick = 0
  for (let i = 0; i < measure.length; i++) {
    const a = measure[i] as Note
    const b = measure[i + 1]
    if (
      a.ticks === 1 &&
      a.midi !== null &&
      tick % 2 === 0 &&
      b &&
      b.ticks === 1 &&
      b.midi !== null
    ) {
      pairs.push([a.id, b.id])
      tick += 2
      i += 1
    } else {
      tick += a.ticks
    }
  }
  return pairs
}
