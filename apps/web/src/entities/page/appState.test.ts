import { createPiece, fullyBuilt, insertNote, makeNote } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import { applyResult, commitPiece, initialState, redo, switchLevel, undo } from './appState'

function builtState() {
  const s = initialState(2)
  return { ...s, piece: fullyBuilt(createPiece('2/4', 4)) }
}

function withNote(s = builtState()) {
  return applyResult(s, insertNote(s.piece, 0, 0, makeNote(60, 2, 'a')), 'a')
}

describe('app state', () => {
  it('starts with a fresh piece per level', () => {
    expect(initialState(1).piece.measures.length).toBe(0)
    expect(initialState(2).piece.build.sig).toBe(false)
    expect(initialState(3).piece.timeSig).toBe('2/4')
  })
  it('edits record history; undo/redo walk it', () => {
    const s1 = withNote()
    expect(s1.selectedNoteId).toBe('a')
    expect(s1.past.length).toBe(1)
    const s2 = undo(s1)
    expect(s2.piece.measures[0]).toEqual([])
    const s3 = redo(s2)
    expect(s3.piece.measures[0]?.length).toBe(1)
    const fresh = initialState()
    expect(undo(fresh)).toBe(fresh)
  })
  it('a new edit clears the redo stack', () => {
    const s = undo(withNote())
    const s2 = applyResult(s, insertNote(s.piece, 0, 0, makeNote(62, 2, 'b')))
    expect(s2.future).toEqual([])
  })
  it('refused operations do not change state', () => {
    let s = withNote()
    s = applyResult(s, insertNote(s.piece, 0, 1, makeNote(60, 4, 'big')))
    expect(s.piece.measures[0]?.length).toBe(1)
    expect(s.past.length).toBe(1)
  })
  it('switching level starts a blank page of that level with a new id and default title', () => {
    const s0 = withNote({ ...builtState(), title: 'Bài của em' })
    const s = switchLevel(s0, 3)
    expect(s.level).toBe(3)
    expect(s.pageId).not.toBe(s0.pageId)
    expect(s.title).toBe('Trang không tên')
    expect(s.piece.measures.flat().length).toBe(0)
    expect(s.past).toEqual([])
    expect(switchLevel(s, 3)).toBe(s)
  })
  it('commitPiece with the same piece is a no-op', () => {
    const s = initialState()
    expect(commitPiece(s, s.piece)).toBe(s)
  })
})
