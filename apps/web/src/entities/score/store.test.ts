import { addMelodyTrack, insertScoreNote, newScoreFromPreset } from '@vonhac/core'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  apply,
  assembleAll,
  BLANK_ASSEMBLY,
  commit,
  FULL_ASSEMBLY,
  getEditor,
  isAssemblyReady,
  loadScore,
  onEditorFx,
  redo,
  resetAssembly,
  scoreHasContent,
  select,
  setAssemblyPiece,
  setTool,
  toolTicks,
  undo,
} from './store'

const withNote = (bar = 0, p = 60) => {
  const r = insertScoreNote(getEditor().score, bar, 0, { p, d: 4 })
  if (!r.ok) throw new Error(r.reason)
  return r.score
}

beforeEach(() => loadScore(newScoreFromPreset('lop1'), 'a'))

describe('editor store', () => {
  it('commit records history; undo and redo walk it; a new commit clears redo', () => {
    const empty = getEditor().score
    commit(withNote())
    const one = getEditor().score
    expect(getEditor().canUndo).toBe(true)
    undo()
    expect(getEditor().score).toBe(empty)
    expect(getEditor().canRedo).toBe(true)
    redo()
    expect(getEditor().score).toBe(one)
    undo()
    commit(withNote(1))
    expect(getEditor().canRedo).toBe(false)
  })

  it('history: false (sliders) is not undoable; every change bumps rev', () => {
    const rev = getEditor().rev
    commit({ ...getEditor().score, bpm: 120 }, { history: false })
    expect(getEditor().canUndo).toBe(false)
    expect(getEditor().rev).toBe(rev + 1)
  })

  it('history is capped at 100 steps', () => {
    for (let i = 0; i < 120; i++) commit({ ...getEditor().score, bpm: 60 + i })
    let steps = 0
    while (getEditor().canUndo) {
      undo()
      steps++
    }
    expect(steps).toBe(100)
  })

  it('a selection is kept only while it points at a note', () => {
    commit(withNote())
    select({ kind: 'note', bar: 0, index: 0 })
    expect(getEditor().selection).toEqual({ kind: 'note', bar: 0, index: 0 })
    select({ kind: 'note', bar: 0, index: 5 })
    expect(getEditor().selection).toBeNull()
    select({ kind: 'note', bar: 0, index: 0 })
    undo() // the note is gone
    expect(getEditor().selection).toBeNull()
  })

  it('a refusal changes nothing and emits a refused fx', () => {
    const before = getEditor().score
    const seen: string[] = []
    const off = onEditorFx((fx) => seen.push(fx.kind))
    const ok = apply(insertScoreNote(before, 0, 0, { p: 60, d: 32 }), { bar: 0 })
    off()
    expect(ok).toBe(false)
    expect(getEditor().score).toBe(before)
    expect(seen).toEqual(['refused'])
  })

  it('loading a score starts a fresh history and selection', () => {
    commit(withNote())
    select({ kind: 'note', bar: 0, index: 0 })
    loadScore(newScoreFromPreset('lop2'), 'b')
    expect(getEditor()).toMatchObject({ id: 'b', selection: null, canUndo: false })
  })

  it('tool ticks: dotted values are one and a half', () => {
    setTool({ base: 4, dot: true })
    expect(toolTicks(getEditor().tool)).toBe(6)
    setTool({ base: 8, dot: false })
    expect(toolTicks(getEditor().tool)).toBe(8)
  })

  it('blank-sheet assembly: empty scores load BLANK_ASSEMBLY; content scores load FULL_ASSEMBLY', () => {
    const empty = newScoreFromPreset('lop1', { bars: 4, rhythmRows: 0 })
    expect(scoreHasContent(empty)).toBe(false)
    loadScore(empty, 'blank')
    expect(getEditor().assembly).toEqual(BLANK_ASSEMBLY)
    expect(isAssemblyReady(getEditor().assembly)).toBe(false)

    // Setting clef automatically ensures staff is enabled without adding undo history
    setAssemblyPiece('hasClef', true)
    expect(getEditor().assembly).toEqual({
      hasStaff: true,
      hasClef: true,
      hasTimeSig: false,
      hasEndBar: false,
    })
    expect(getEditor().canUndo).toBe(false)
    expect(isAssemblyReady(getEditor().assembly)).toBe(false)

    setAssemblyPiece('hasTimeSig', true)
    expect(isAssemblyReady(getEditor().assembly)).toBe(true)

    resetAssembly()
    expect(getEditor().assembly).toEqual(BLANK_ASSEMBLY)

    assembleAll()
    expect(getEditor().assembly).toEqual(FULL_ASSEMBLY)

    // A score with a melody note, extra melody, or rhythm row loads FULL_ASSEMBLY immediately
    const withMelodyNote = insertScoreNote(empty, 0, 0, { p: 64, d: 4 })
    if (!withMelodyNote.ok) throw new Error(withMelodyNote.reason)
    expect(scoreHasContent(withMelodyNote.score)).toBe(true)
    loadScore(withMelodyNote.score, 'mel')
    expect(getEditor().assembly).toEqual(FULL_ASSEMBLY)

    const withExtra = addMelodyTrack(empty, 'sao')
    if (!withExtra.ok) throw new Error(withExtra.reason)
    expect(scoreHasContent(withExtra.score)).toBe(true)
    loadScore(withExtra.score, 'extra')
    expect(getEditor().assembly).toEqual(FULL_ASSEMBLY)

    const withRhythm = newScoreFromPreset('lop1', { bars: 4, rhythmRows: 1 })
    expect(scoreHasContent(withRhythm)).toBe(true)
    loadScore(withRhythm, 'rhy')
    expect(getEditor().assembly).toEqual(FULL_ASSEMBLY)
  })
})
