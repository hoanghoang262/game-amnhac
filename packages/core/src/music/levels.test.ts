import { describe, expect, it } from 'vitest'
import { keyToMidi, shiftBase } from './keyboard'
import { canWrite, LEVELS, writablePitches } from './levels'
import { pianoKeys, WHITE_KEY_COUNT } from './pianoLayout'

describe('levels', () => {
  it('Lớp 1: beads Đô..Si + high Đô, no staff, 8 measures of 2/4', () => {
    const l = LEVELS[1]
    expect(l.staff).toBe(false)
    expect(l.palette.map((p) => (p.kind === 'bead' ? p.midi : -1))).toEqual([
      60, 62, 64, 65, 67, 69, 71, 72,
    ])
    expect(l.defaultMeasures).toBe(8)
    expect(l.timeSigs).toEqual(['2/4'])
  })
  it('Lớp 2: quarter, half, quarter rest; C4–C5; 2/4; up to 8 measures', () => {
    const l = LEVELS[2]
    expect(l.palette.map((p) => (p.kind === 'bead' ? 'bead' : `${p.kind}${p.ticks}`))).toEqual([
      'note2',
      'note4',
      'rest2',
    ])
    expect(l.range).toEqual({ min: 60, max: 72 })
    expect(l.timeSigs).toEqual(['2/4'])
    expect([l.defaultMeasures, l.maxMeasures]).toEqual([4, 8])
  })
  it('Lớp 3: eighth, quarter, half, quarter rest; C4–G5; both signatures', () => {
    const l = LEVELS[3]
    expect(l.palette.map((p) => (p.kind === 'bead' ? 'bead' : `${p.kind}${p.ticks}`))).toEqual([
      'note1',
      'note2',
      'note4',
      'rest2',
    ])
    expect(l.range).toEqual({ min: 60, max: 79 })
    expect(l.timeSigs).toEqual(['2/4', '3/4'])
  })
  it('writable pitches are natural and in range', () => {
    expect(writablePitches(2)).toEqual([60, 62, 64, 65, 67, 69, 71, 72])
    expect(writablePitches(3).at(-1)).toBe(79)
    expect(canWrite(2, 61)).toBe(false)
    expect(canWrite(2, 74)).toBe(false)
    expect(canWrite(3, 74)).toBe(true)
    expect(canWrite(3, 59)).toBe(false)
  })
})

describe('piano layout and keyboard', () => {
  it('has 37 keys: 22 white, 15 black, C3..C6', () => {
    const keys = pianoKeys()
    expect(keys.length).toBe(37)
    expect(keys.filter((k) => !k.black).length).toBe(WHITE_KEY_COUNT)
    expect(keys[0]?.midi).toBe(48)
    expect(keys.at(-1)?.midi).toBe(84)
  })
  it('black keys know the white key on their left', () => {
    const keys = pianoKeys()
    const cs = keys.find((k) => k.midi === 49)
    expect(cs?.black && cs.whiteIndex).toBe(0)
    expect(keys.find((k) => k.midi === 50)?.whiteIndex).toBe(1)
  })
  it('home row = white keys from middle C, row above = black', () => {
    expect(
      ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'].map((c) => keyToMidi(c)),
    ).toEqual([60, 62, 64, 65, 67, 69, 71, 72])
    expect(keyToMidi('KeyW')).toBe(61)
    expect(keyToMidi('KeyQ')).toBeNull()
  })
  it('octave shift moves the base and clips to the piano', () => {
    expect(keyToMidi('KeyA', shiftBase(60, -1))).toBe(48)
    expect(shiftBase(48, -1)).toBe(48)
    expect(shiftBase(72, 1)).toBe(72)
    expect(keyToMidi('Quote', 72)).toBeNull()
  })
})
