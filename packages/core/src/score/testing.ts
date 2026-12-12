import type { Score } from '@vonhac/contracts'
import {
  addBar,
  insertScoreNote,
  type ScoreResult,
  setKey,
  setLyric,
  setPickup,
  setRhythmHit,
  setVerses,
} from './edit'
import { newScoreFromPreset } from './presets'

/** Test helpers only (imported by *.test.ts). */

/** Deterministic xorshift so property loops are reproducible. */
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

export function must(r: ScoreResult): Score {
  if (!r.ok) throw new Error(`refused: ${r.reason}`)
  return r.score
}

const SCALE = [60, 62, 64, 65, 67, 69, 71, 72]

/**
 * A real-song shape: 2/4, pickup of one eighth, `bars` full bars (default 16), two verses, key F,
 * one rhythm row hitting every beat. Bars alternate quarter+quarter and eighth pair+quarter.
 */
export function songScore(bars = 16): Score {
  let s = newScoreFromPreset('lop3', { bars, rhythmRows: 1, title: 'Bài thử' })
  s = setKey(s, 'F')
  s = setVerses(s, 2)
  s = must(setPickup(s, 2))
  let k = 0
  s = must(insertScoreNote(s, 0, 0, { p: SCALE[k++ % 8] as number, d: 2 }))
  s = must(setLyric(s, 0, 0, 0, 'Ai'))
  for (let b = 1; b <= bars; b++) {
    const ds = b % 2 === 0 ? [2, 2, 4] : [4, 4]
    ds.forEach((d, i) => {
      s = must(insertScoreNote(s, b, i, { p: SCALE[k++ % 8] as number, d }))
      s = must(setLyric(s, b, i, 0, `a${b}`))
      if (b % 4 === 0) s = must(setLyric(s, b, i, 1, `b${b}`))
    })
    s = must(setRhythmHit(s, 'r1', b, 0, { d: 4 }))
    s = must(setRhythmHit(s, 'r1', b, 4, { d: 4 }))
  }
  return s
}

export { addBar }
