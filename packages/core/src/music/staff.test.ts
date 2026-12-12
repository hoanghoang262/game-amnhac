import { describe, expect, it } from 'vitest'
import { ledgerSteps, midiToStep, stemUp, stepToMidi, stepToY, yToMidi, yToStep } from './staff'

const G = { bottomLineY: 100, lineGap: 20 }

describe('treble staff mapping', () => {
  it('puts the five lines at E4 G4 B4 D5 F5', () => {
    expect([64, 67, 71, 74, 77].map((m) => midiToStep(m))).toEqual([0, 2, 4, 6, 8])
  })
  it('spaces are F4 A4 C5 E5', () => {
    expect([65, 69, 72, 76].map((m) => midiToStep(m))).toEqual([1, 3, 5, 7])
  })
  it('C4 sits on the ledger line below, G5 above the staff', () => {
    expect(midiToStep(60)).toBe(-2)
    expect(midiToStep(62)).toBe(-1)
    expect(midiToStep(79)).toBe(9)
  })
  it('has no step for black keys', () => {
    expect(midiToStep(61)).toBeNull()
  })
  it('round-trips every natural note C3..C6', () => {
    for (let m = 48; m <= 84; m++) {
      const s = midiToStep(m)
      if (s !== null) expect(stepToMidi(s)).toBe(m)
    }
  })
  it('ledger lines', () => {
    expect(ledgerSteps(-2)).toEqual([-2])
    expect(ledgerSteps(-1)).toEqual([])
    expect(ledgerSteps(-4)).toEqual([-2, -4])
    expect(ledgerSteps(0)).toEqual([])
    expect(ledgerSteps(8)).toEqual([])
    expect(ledgerSteps(9)).toEqual([])
    expect(ledgerSteps(10)).toEqual([10])
    expect(ledgerSteps(11)).toEqual([10])
  })
  it('stems down from the middle line up', () => {
    expect(stemUp(midiToStep(60) as number)).toBe(true)
    expect(stemUp(midiToStep(71) as number)).toBe(false)
    expect(stemUp(midiToStep(67) as number)).toBe(true)
  })
  it('converts step <-> y', () => {
    expect(stepToY(0, G)).toBe(100)
    expect(stepToY(8, G)).toBe(20)
    expect(stepToY(-2, G)).toBe(120)
    expect(yToStep(61, G)).toBe(4)
    expect(yToStep(96, G)).toBe(0)
  })
  it('y snaps to the nearest pitch within the range', () => {
    const l2 = { min: 60, max: 72 }
    expect(yToMidi(100, G, l2)).toBe(64)
    expect(yToMidi(92, G, l2)).toBe(65) // closer to step 1 (y=90)
    expect(yToMidi(121, G, l2)).toBe(60)
    expect(yToMidi(500, G, l2)).toBe(60)
    expect(yToMidi(-500, G, l2)).toBe(72)
    expect(yToMidi(-500, G, { min: 60, max: 79 })).toBe(79)
  })
})
