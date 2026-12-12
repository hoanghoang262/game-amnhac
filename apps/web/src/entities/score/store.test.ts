import { insertScoreNote, newScoreFromPreset } from '@vonhac/core'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  apply,
  commit,
  getEditor,
  loadScore,
  onEditorFx,
  redo,
  select,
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
})
