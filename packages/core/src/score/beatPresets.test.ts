import {
  barCapacity,
  isScoreDuration,
  MAX_RHYTHM_ROWS,
  parseStoredScore,
  SCORE_TIME_SIGS,
  toStoredScore,
} from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import { applyBeatPreset, BEAT_PRESETS, type BeatPresetId, getBeatPreset } from './beatPresets'
import { setPickup, setVolume } from './edit'
import { barCount, ticksUsed } from './model'
import { newScoreFromPreset } from './presets'
import { must } from './testing'

const EXPECTED_IDS: BeatPresetId[] = [
  'vui-tuoi',
  'hanh-khuc',
  'vo-tay',
  'dieu-nhay-34',
  'dan-ca-44',
  'trong-hoi',
]

describe('beatPresets', () => {
  it('exposes the 6 curated presets with valid metadata and full-bar patterns', () => {
    expect(BEAT_PRESETS.map((p) => p.id)).toEqual(EXPECTED_IDS)
    for (const p of BEAT_PRESETS) {
      expect(getBeatPreset(p.id)).toBe(p)
      expect(p.name.length).toBeGreaterThan(2)
      expect(p.rows.length).toBeGreaterThanOrEqual(1)
      expect(p.rows.length).toBeLessThanOrEqual(MAX_RHYTHM_ROWS)
      for (const sig of SCORE_TIME_SIGS) {
        const cap = barCapacity(sig)
        for (const row of p.rows) {
          const pat = row.patterns[sig]
          expect(ticksUsed(pat), `${p.id} ${row.instrument} ${sig}`).toBe(cap)
          for (const h of pat) expect(isScoreDuration(h.d)).toBe(true)
          expect(pat.some((h) => !h.rest)).toBe(true)
        }
      }
    }
  })

  it('applyBeatPreset populates every bar for 2/4, 3/4, 4/4 and produces a valid stored score', () => {
    for (const sig of SCORE_TIME_SIGS) {
      const cap = barCapacity(sig)
      for (const preset of BEAT_PRESETS) {
        const base = newScoreFromPreset('lop1', { bars: 8, timeSig: sig })
        const out = applyBeatPreset(base, preset.id)
        expect(out.rhythm).toHaveLength(preset.rows.length)
        expect(Object.keys(out.volumes.rows).sort()).toEqual(out.rhythm.map((r) => r.id).sort())
        for (const row of out.rhythm) {
          expect(row.bars).toHaveLength(barCount(base))
          for (const bar of row.bars) expect(ticksUsed(bar)).toBe(cap)
        }
        expect(parseStoredScore(toStoredScore(out)).ok).toBe(true)
      }
    }
  })

  it('leaves pickup bar empty and preserves existing row volumes when reusing row ids', () => {
    let s = newScoreFromPreset('lop1', { bars: 4, timeSig: '3/4' })
    s = setVolume(s, 'r1', 0.45)
    s = must(setPickup(s, 4))
    const out = applyBeatPreset(s, 'dieu-nhay-34')
    expect(out.rhythm[0]?.bars[0]).toEqual([])
    expect(out.rhythm[1]?.bars[0]).toEqual([])
    expect(ticksUsed(out.rhythm[0]?.bars[1] ?? [])).toBe(12)
    expect(out.volumes.rows.r1).toBe(0.45)
    expect(out.volumes.rows.r2).toBe(0.8)
    expect(parseStoredScore(toStoredScore(out)).ok).toBe(true)
  })
})
