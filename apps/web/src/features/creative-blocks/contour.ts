import type { PercId, Score } from '@vonhac/contracts'
import { type BeatPreset, hasPickup, type Motif, noteColor } from '@vonhac/core'

export interface ContourDot {
  onset: number
  x: number
  y: number
  color: string
  midi: number
  d: number
}

const DEFAULT_DOT_COLOR = '#e53935'

/**
 * Pure helper computing colorful pitch-dot sparkline coordinates for a 2-bar motif preview.
 * Higher pitches map near the top (`padY`), lower pitches near the bottom (`height - padY`),
 * and horizontal spacing reflects note onset times across both bars.
 */
export function motifContourDots(motif: Motif, width = 88, height = 24): ContourDot[] {
  const flat: { midi: number; d: number; onset: number }[] = []
  let tick = 0
  for (const bar of motif.bars) {
    for (const note of bar) {
      if (note.p !== null) {
        flat.push({ midi: note.p, d: note.d, onset: tick })
      }
      tick += note.d
    }
  }
  if (flat.length === 0) return []

  const padX = Math.min(8, width * 0.12)
  const padY = Math.min(5, height * 0.22)
  const usableW = Math.max(1, width - padX * 2)
  const usableH = Math.max(1, height - padY * 2)

  let minP = Number.POSITIVE_INFINITY
  let maxP = Number.NEGATIVE_INFINITY
  for (const item of flat) {
    if (item.midi < minP) minP = item.midi
    if (item.midi > maxP) maxP = item.midi
  }
  const pitchSpan = maxP - minP
  const maxOnset = flat[flat.length - 1]?.onset ?? 0

  return flat.map((item, idx) => {
    const tX =
      flat.length === 1
        ? 0.5
        : maxOnset > 0
          ? item.onset / maxOnset
          : idx / Math.max(1, flat.length - 1)
    const tY = pitchSpan > 0 ? (item.midi - minP) / pitchSpan : 0.5
    const x = Math.round((padX + tX * usableW) * 100) / 100
    const y = Math.round((padY + (1 - tY) * usableH) * 100) / 100
    return {
      onset: item.onset,
      x,
      y,
      color: noteColor(item.midi) ?? DEFAULT_DOT_COLOR,
      midi: item.midi,
      d: item.d,
    }
  })
}

/** First pitched MIDI note in a motif, or null if all rests. */
export function motifFirstPitch(motif: Motif): number | null {
  for (const bar of motif.bars) {
    for (const note of bar) {
      if (note.p !== null) return note.p
    }
  }
  return null
}

/** Distinct percussion instrument icons representing a beat preset (in track order). */
export function beatPresetInstruments(preset: BeatPreset): PercId[] {
  const seen = new Set<PercId>()
  const out: PercId[] = []
  for (const row of preset.rows) {
    if (!seen.has(row.instrument)) {
      seen.add(row.instrument)
      out.push(row.instrument)
    }
  }
  return out
}

/** Check whether the score's current rhythm rows match a given beat preset. */
export function isBeatPresetActive(score: Score, preset: BeatPreset): boolean {
  if (score.rhythm.length !== preset.rows.length) return false
  const sampleBar = hasPickup(score) ? 1 : 0
  return preset.rows.every((spec, idx) => {
    const row = score.rhythm[idx]
    if (!row || row.instrument !== spec.instrument) return false
    const expected = spec.patterns[score.timeSig]
    const actual = row.bars[sampleBar] ?? []
    if (actual.length !== expected.length) return false
    return expected.every(
      (h, i) => actual[i]?.d === h.d && Boolean(actual[i]?.rest) === Boolean(h.rest),
    )
  })
}
