import { MIDI_C3, MIDI_C4, MIDI_C5, MIDI_C6 } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import {
  codeToMidi,
  codeToOctaveShift,
  defaultFullStartOctave,
  formatFullKeyLabel,
  isEditableTarget,
  midiToKeyCap,
  midiToStaffNote,
  shiftFullStartOctave,
  sliceFullOctaveWindow,
} from './keyboardMap'

describe('full-piano octave window slicing', () => {
  it('defaults to 2 octaves C4..C6 (15 white keys, 10 black keys)', () => {
    const start = defaultFullStartOctave(2)
    expect(start).toBe(4)
    const win = sliceFullOctaveWindow(2, start)
    expect(win.minMidi).toBe(MIDI_C4)
    expect(win.maxMidi).toBe(MIDI_C6)
    expect(win.whiteCount).toBe(15)
    expect(win.blacks).toHaveLength(10)
    expect(win.canShiftLeft).toBe(true)
    expect(win.canShiftRight).toBe(false)
  })

  it('supports 1, 2, and 3 octave windows with clamped shifting', () => {
    expect(sliceFullOctaveWindow(1, 3).keys).toHaveLength(13)
    expect(sliceFullOctaveWindow(2, 3).keys).toHaveLength(25)
    expect(sliceFullOctaveWindow(3, 3).keys).toHaveLength(37)
    expect(shiftFullStartOctave(1, 3, -1)).toBe(3)
    expect(shiftFullStartOctave(1, 5, 1)).toBe(5)
    expect(shiftFullStartOctave(2, 4, -1)).toBe(3)
    expect(shiftFullStartOctave(3, 3, 1)).toBe(3)
  })
})

describe('full-piano computer keyboard to MIDI mapping', () => {
  it('maps white keys A S D F G H J K L relative to the window start octave', () => {
    expect(codeToMidi('KeyA', 4)).toBe(60) // C4
    expect(codeToMidi('KeyS', 4)).toBe(62) // D4
    expect(codeToMidi('KeyD', 4)).toBe(64) // E4
    expect(codeToMidi('KeyF', 4)).toBe(65) // F4
    expect(codeToMidi('KeyG', 4)).toBe(67) // G4
    expect(codeToMidi('KeyH', 4)).toBe(69) // A4
    expect(codeToMidi('KeyJ', 4)).toBe(71) // B4
    expect(codeToMidi('KeyK', 4)).toBe(72) // C5
    expect(codeToMidi('KeyL', 4)).toBe(74) // D5
  })

  it('maps black keys W E T Y U O P relative to the window start octave', () => {
    expect(codeToMidi('KeyW', 4)).toBe(61) // C#4
    expect(codeToMidi('KeyE', 4)).toBe(63) // D#4
    expect(codeToMidi('KeyT', 4)).toBe(66) // F#4
    expect(codeToMidi('KeyY', 4)).toBe(68) // G#4
    expect(codeToMidi('KeyU', 4)).toBe(70) // A#4
    expect(codeToMidi('KeyO', 4)).toBe(73) // C#5
    expect(codeToMidi('KeyP', 4)).toBe(75) // D#5
  })

  it('adapts to octave shifts and clips notes above C6', () => {
    expect(codeToMidi('KeyA', 3)).toBe(MIDI_C3)
    expect(codeToMidi('KeyA', 5)).toBe(MIDI_C5)
    expect(codeToMidi('KeyK', 5)).toBe(MIDI_C6)
    expect(codeToMidi('KeyL', 5)).toBeNull()
    expect(codeToMidi('KeyQ', 4)).toBeNull()
  })

  it('resolves keycap badges, octave shift keys, and editable targets', () => {
    expect(midiToKeyCap(60, 4)).toBe('A')
    expect(midiToKeyCap(61, 4)).toBe('W')
    expect(midiToKeyCap(72, 4)).toBe('K')
    expect(midiToKeyCap(84, 4)).toBeNull()

    expect(codeToOctaveShift('KeyZ')).toBe(-1)
    expect(codeToOctaveShift('KeyX')).toBe(1)
    expect(codeToOctaveShift('KeyA')).toBeNull()

    expect(isEditableTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true)
    expect(
      isEditableTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
    ).toBe(true)
    expect(isEditableTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })

  it('computes treble-staff visual notes including ledger lines and sharps', () => {
    const c4 = midiToStaffNote(MIDI_C4)
    expect(c4?.step).toBe(-2)
    expect(c4?.accidental).toBe(false)
    expect(c4?.ledgers).toEqual([-2])
    expect(c4?.solfege).toBe('Đô')

    const cSharp4 = midiToStaffNote(61)
    expect(cSharp4?.step).toBe(-2)
    expect(cSharp4?.accidental).toBe(true)
    expect(cSharp4?.ledgers).toEqual([-2])

    const c6 = midiToStaffNote(MIDI_C6)
    expect(c6?.step).toBe(12)
    expect(c6?.ledgers).toEqual([10, 12])
    expect(c6?.stemUp).toBe(false)

    expect(formatFullKeyLabel(65, 'solfege')).toBe('Pha')
    expect(formatFullKeyLabel(60, 'letter')).toBe('C4')
  })
})
