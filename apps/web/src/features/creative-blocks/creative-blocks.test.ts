import {
  applyBeatPreset,
  BEAT_PRESETS,
  getMotif,
  MOTIFS,
  newCreativeScore,
  noteColor,
} from '@vonhac/core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadScore } from '@/entities/score'
import { BeatPresetList } from './BeatPresetList'
import {
  beatPresetInstruments,
  isBeatPresetActive,
  motifContourDots,
  motifFirstPitch,
} from './contour'
import { MotifList } from './MotifList'

describe('creative-blocks contour helpers', () => {
  it('computes bounded rainbow pitch-dot contours for every motif', () => {
    for (const motif of MOTIFS) {
      const dots = motifContourDots(motif, 88, 24)
      expect(dots.length).toBeGreaterThan(0)
      for (const dot of dots) {
        expect(dot.x).toBeGreaterThanOrEqual(0)
        expect(dot.x).toBeLessThanOrEqual(88)
        expect(dot.y).toBeGreaterThanOrEqual(0)
        expect(dot.y).toBeLessThanOrEqual(24)
        expect(dot.color).toBe(noteColor(dot.midi))
      }
    }
  })

  it('places higher pitches higher (smaller y) than lower pitches', () => {
    const rising = getMotif('buoc-len')
    const dots = motifContourDots(rising, 88, 24)
    const first = dots[0]
    const last = dots[dots.length - 1]
    expect(first).toBeDefined()
    expect(last).toBeDefined()
    if (!first || !last) return
    expect(last.y).toBeLessThan(first.y)
    expect(last.x).toBeGreaterThan(first.x)
  })

  it('returns the first pitch of a motif and detects active beat presets', () => {
    expect(motifFirstPitch(getMotif('buoc-len'))).toBe(60)
    expect(motifFirstPitch(getMotif('tieng-chuong'))).toBe(72)

    const blank = newCreativeScore({ bars: 4, timeSig: '2/4' })
    const preset = BEAT_PRESETS[0]
    expect(preset).toBeDefined()
    if (!preset) return
    expect(isBeatPresetActive(blank, preset)).toBe(false)
    expect(beatPresetInstruments(preset)).toEqual(['trong', 'thanh-phach'])

    const applied = applyBeatPreset(blank, preset.id)
    expect(isBeatPresetActive(applied, preset)).toBe(true)
  })
})

describe('creative-blocks component smoke rendering', () => {
  beforeEach(() => {
    loadScore(newCreativeScore({ bars: 4, timeSig: '2/4' }), 'cb-smoke')
  })

  it('renders all 6 beat preset cards with Vietnamese labels and meter badges', () => {
    const html = renderToStaticMarkup(createElement(BeatPresetList))
    for (const preset of BEAT_PRESETS) {
      expect(html).toContain(`data-preset="${preset.id}"`)
      expect(html).toContain(preset.name)
      expect(html).toContain(preset.timeSig)
    }
  })

  it('renders all 8 motif cards with SVG contour dots and Vietnamese labels', () => {
    const html = renderToStaticMarkup(createElement(MotifList))
    for (const motif of MOTIFS) {
      expect(html).toContain(`data-motif="${motif.id}"`)
      expect(html).toContain(motif.name)
    }
    expect(html).toContain('<circle')
    expect(html).toContain('<polyline')
  })
})
