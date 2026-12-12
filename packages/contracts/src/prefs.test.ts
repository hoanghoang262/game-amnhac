import { describe, expect, it } from 'vitest'
import { sanitizePrefs } from './prefs'

describe('sanitizePrefs', () => {
  it('falls back to defaults for malformed values and clamps numbers', () => {
    const p = sanitizePrefs({
      instrument: 'tuba',
      volume: 5,
      staffZoom: 'big',
      octaves: 7,
      dockOpen: 'yes',
      sustain: true,
    })
    expect(p.instrument).toBe('piano')
    expect(p.volume).toBe(1)
    expect(p.staffZoom).toBe(1)
    expect(p.octaves).toBe(0)
    expect(p.dockOpen).toBe(true)
    expect(p.sustain).toBe(false)
    expect(sanitizePrefs(null).volume).toBe(0.9)
    expect(sanitizePrefs({ instrument: 'flute', octaves: 1.5 }).octaves).toBe(1.5)
    expect(sanitizePrefs({}).metronome).toBe(false)
    expect(sanitizePrefs({ metronome: true }).metronome).toBe(true)
    expect(sanitizePrefs({ metronome: 'on' }).metronome).toBe(false)
  })
})
