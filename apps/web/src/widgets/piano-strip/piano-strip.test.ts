import { MIDI_C3, MIDI_C4, MIDI_C5, MIDI_C6 } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import {
  clampStartOctave,
  defaultStartOctave,
  formatKeyLabel,
  labelModeButtonText,
  nextLabelMode,
  shiftOctaveWindow,
  sliceOctaveWindow,
} from './octaveWindow'

describe('piano-strip octave window slicing', () => {
  it('defaults to 2 octaves starting at C4 (C4..C6 = 15 white keys)', () => {
    const start = defaultStartOctave(2)
    expect(start).toBe(4)
    const win = sliceOctaveWindow(2, start)
    expect(win.minMidi).toBe(MIDI_C4)
    expect(win.maxMidi).toBe(MIDI_C6)
    expect(win.whiteCount).toBe(15)
    expect(win.whites).toHaveLength(15)
    expect(win.blacks).toHaveLength(10)
    expect(win.keys).toHaveLength(25)
    expect(win.canShiftLeft).toBe(true)
    expect(win.canShiftRight).toBe(false)
    expect(win.whites[0]?.localWhiteIndex).toBe(0)
    expect(win.whites[14]?.localWhiteIndex).toBe(14)
    expect(win.blacks[0]?.localWhiteIndex).toBe(0)
  })

  it('slices 1-octave windows with accurate shift bounds across C3..C6', () => {
    const c3 = sliceOctaveWindow(1, 3)
    expect(c3.minMidi).toBe(MIDI_C3)
    expect(c3.maxMidi).toBe(MIDI_C4)
    expect(c3.whiteCount).toBe(8)
    expect(c3.blacks).toHaveLength(5)
    expect(c3.keys).toHaveLength(13)
    expect(c3.canShiftLeft).toBe(false)
    expect(c3.canShiftRight).toBe(true)

    const c4 = sliceOctaveWindow(1, 4)
    expect(c4.minMidi).toBe(MIDI_C4)
    expect(c4.maxMidi).toBe(MIDI_C5)
    expect(c4.canShiftLeft).toBe(true)
    expect(c4.canShiftRight).toBe(true)

    const c5 = sliceOctaveWindow(1, 5)
    expect(c5.minMidi).toBe(MIDI_C5)
    expect(c5.maxMidi).toBe(MIDI_C6)
    expect(c5.canShiftLeft).toBe(true)
    expect(c5.canShiftRight).toBe(false)
  })

  it('slices 3-octave window to full 37 keys C3..C6 and disables shifting', () => {
    const win = sliceOctaveWindow(3, 5)
    expect(win.startOctave).toBe(3)
    expect(win.endOctave).toBe(6)
    expect(win.minMidi).toBe(MIDI_C3)
    expect(win.maxMidi).toBe(MIDI_C6)
    expect(win.whiteCount).toBe(22)
    expect(win.blacks).toHaveLength(15)
    expect(win.keys).toHaveLength(37)
    expect(win.canShiftLeft).toBe(false)
    expect(win.canShiftRight).toBe(false)
  })

  it('clamps start octave and shifts safely at boundaries', () => {
    expect(clampStartOctave(2, 1)).toBe(3)
    expect(clampStartOctave(2, 9)).toBe(4)
    expect(clampStartOctave(1, 2)).toBe(3)
    expect(clampStartOctave(1, 6)).toBe(5)
    expect(shiftOctaveWindow(2, 4, 1)).toBe(4)
    expect(shiftOctaveWindow(2, 4, -1)).toBe(3)
    expect(shiftOctaveWindow(2, 3, -1)).toBe(3)
    expect(shiftOctaveWindow(3, 3, 1)).toBe(3)
  })

  it('cycles label modes and formats Vietnamese solfège (Pha) and letters', () => {
    expect(nextLabelMode('solfege')).toBe('letter')
    expect(nextLabelMode('letter')).toBe('none')
    expect(nextLabelMode('none')).toBe('solfege')

    expect(labelModeButtonText('solfege')).toBe('Đô Rê Mi')
    expect(labelModeButtonText('letter')).toBe('C D E')
    expect(labelModeButtonText('none')).toBe('Ẩn tên')

    expect(formatKeyLabel(60, 'solfege')).toBe('Đô')
    expect(formatKeyLabel(65, 'solfege')).toBe('Pha')
    expect(formatKeyLabel(60, 'letter')).toBe('C4')
    expect(formatKeyLabel(62, 'letter')).toBe('D')
    expect(formatKeyLabel(60, 'none')).toBe('')
  })
})
