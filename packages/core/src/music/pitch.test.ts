import { describe, expect, it } from 'vitest'
import {
  isBlackKey,
  midiToFreq,
  naturalIndex,
  naturalMidi,
  naturalsInRange,
  noteColor,
  noteInk,
  noteName,
  noteNameWithOctave,
  octaveOf,
  pitchClass,
} from './pitch'

describe('pitch', () => {
  it('names notes in Vietnamese solfège and letters', () => {
    expect(noteName(60)).toBe('Đô')
    expect([60, 62, 64, 65, 67, 69, 71].map((m) => noteName(m))).toEqual([
      'Đô',
      'Rê',
      'Mi',
      'Pha',
      'Son',
      'La',
      'Si',
    ])
    expect([60, 62, 64, 65, 67, 69, 71].map((m) => noteName(m, 'letter')).join('')).toBe('CDEFGAB')
    expect(noteName(61)).toBe('Đô♯')
    expect(noteName(66, 'letter')).toBe('F♯')
  })
  it('adds octave numbers', () => {
    expect(noteNameWithOctave(60, 'letter')).toBe('C4')
    expect(noteNameWithOctave(48, 'solfege')).toBe('Đô 3')
    expect(octaveOf(84)).toBe(6)
    expect(octaveOf(59)).toBe(3)
  })
  it('identifies black keys and pitch classes', () => {
    expect([61, 63, 66, 68, 70].every(isBlackKey)).toBe(true)
    expect([60, 62, 64, 65, 67, 69, 71].some(isBlackKey)).toBe(false)
    expect(pitchClass(-1)).toBe(11)
    expect(naturalIndex(61)).toBeNull()
    expect(naturalIndex(71)).toBe(6)
  })
  it('colours follow the spec and repeat per octave', () => {
    expect(noteColor(60)).toBe('#e53935')
    expect(noteColor(62)).toBe('#fb8c00')
    expect(noteColor(64)).toBe('#fdd835')
    expect(noteColor(65)).toBe('#43a047')
    expect(noteColor(67)).toBe('#00acc1')
    expect(noteColor(69)).toBe('#1e88e5')
    expect(noteColor(71)).toBe('#8e24aa')
    expect(noteColor(72)).toBe(noteColor(60))
    expect(noteColor(61)).toBeNull()
    expect(noteInk(64)).toBe('#1f2421')
  })
  it('converts natural index + octave to midi', () => {
    expect(naturalMidi(0, 4)).toBe(60)
    expect(naturalMidi(6, 4)).toBe(71)
    expect(naturalMidi(0, 3)).toBe(48)
  })
  it('computes frequency', () => {
    expect(midiToFreq(69)).toBeCloseTo(440)
    expect(midiToFreq(60)).toBeCloseTo(261.626, 2)
    expect(midiToFreq(81)).toBeCloseTo(880)
  })
  it('lists naturals in a range', () => {
    expect(naturalsInRange(60, 72)).toEqual([60, 62, 64, 65, 67, 69, 71, 72])
  })
})
