import { FORMAT_KIND, FORMAT_VERSION, type StoredPage } from './page'

/** Shared fixtures for the contract tests only. */

export const page: StoredPage = {
  kind: FORMAT_KIND,
  version: FORMAT_VERSION,
  title: 'Bài của em',
  level: 2,
  bpm: 90,
  timeSig: '2/4',
  build: { clefs: [true], sig: true, end: true },
  measures: [[{ p: 60, d: 2 }], [{ p: 62, d: 2 }], [{ p: 64, d: 2 }], [{ p: null, d: 2 }]],
}

export const NOW = '2026-12-11T08:00:00.000Z'

/** Deterministic xorshift so "property" loops are reproducible. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 0x100000000
  }
}

/** Junk values every object validator must reject. */
export const JUNK: unknown[] = [null, undefined, 0, 1, '', 'x', true, [], [1], () => 1, NaN]
