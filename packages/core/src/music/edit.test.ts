import { describe, expect, it } from 'vitest'
import {
  copyMeasureNotes,
  duplicateMeasure,
  pasteMeasureNotes,
  stepNatural,
  transposePiece,
} from './edit'
import { makeNote } from './note'
import { createPiece } from './piece'

const base = () => {
  const p = createPiece('2/4', 4)
  return { ...p, measures: [[makeNote(60, 2), makeNote(62, 2)], [], [], []] }
}

describe('measure editing', () => {
  it('copies with fresh ids and pastes over a measure', () => {
    const p = base()
    const copy = copyMeasureNotes(p, 0)
    expect(copy[0]?.id).not.toBe(p.measures[0]?.[0]?.id)
    const r = pasteMeasureNotes(p, 2, copy, 2)
    expect(r.ok && r.piece.measures[2]?.map((n) => n.midi)).toEqual([60, 62])
  })
  it('duplicates into the next measure and refuses past the end', () => {
    const r = duplicateMeasure(base(), 0, 2)
    expect(r.ok && r.piece.measures[1]?.length).toBe(2)
    expect(duplicateMeasure(base(), 3, 2).ok).toBe(false)
  })
  it('transposes by natural steps within the level range', () => {
    const r = transposePiece(base(), 1, 2)
    expect(r.ok && r.piece.measures[0]?.map((n) => n.midi)).toEqual([62, 64])
    expect(transposePiece(base(), 30, 2).ok).toBe(false)
  })
})

describe('paste validation and natural steps', () => {
  it('refuses a paste that does not fit the measure or the level', () => {
    const p = base()
    const tooLong = [makeNote(60, 2), makeNote(62, 2), makeNote(64, 2)]
    const r = pasteMeasureNotes(p, 2, tooLong, 2)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.reason).toBe('full')
    // an eighth note is not writable on Lớp 2
    const eighths = [makeNote(60, 1), makeNote(62, 1)]
    expect(pasteMeasureNotes(p, 2, eighths, 2).ok).toBe(false)
    expect(pasteMeasureNotes(p, 2, eighths, 3).ok).toBe(true)
  })
  it('Lớp 1 only takes whole quarter beats', () => {
    const p = createPiece('2/4', 4)
    const half = [makeNote(60, 4)]
    expect(pasteMeasureNotes(p, 0, half, 1).ok).toBe(false)
    expect(pasteMeasureNotes(p, 0, [makeNote(60, 2), makeNote(62, 2)], 1).ok).toBe(true)
  })
  it('stepNatural skips black keys', () => {
    expect(stepNatural(64, 1)).toBe(65)
    expect(stepNatural(65, -1)).toBe(64)
    expect(stepNatural(71, 1)).toBe(72)
    expect(stepNatural(60, 3)).toBe(65)
  })
})
