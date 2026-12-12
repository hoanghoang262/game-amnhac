import { createPiece, makeNote } from '@vonhac/core'
import { beforeEach, describe, expect, it } from 'vitest'
import { actions } from './store'
import { buildFullPage } from './testing'

beforeEach(() => {
  actions.newPage()
})

describe('store pitch guard', () => {
  it('refuses black keys and out-of-range pitches', () => {
    buildFullPage(2)
    expect(actions.insertNote(0, 0, makeNote(61, 2))).toEqual({ ok: false, reason: 'invalid' })
    expect(actions.insertNote(0, 0, makeNote(74, 2))).toEqual({ ok: false, reason: 'invalid' })
    expect(actions.appendNote(makeNote(59, 2))).toEqual({ ok: false, reason: 'invalid' })
    expect(actions.getState().piece.measures.flat().length).toBe(0)
  })
  it('accepts natural in-range pitches and rests', () => {
    buildFullPage(2)
    expect(actions.insertNote(0, 0, makeNote(60, 2, 'a')).ok).toBe(true)
    expect(actions.insertNote(0, 1, makeNote(null, 2, 'r')).ok).toBe(true)
    expect(actions.appendNote(makeNote(72, 2)).ok).toBe(true)
  })
  it('setPitch checks the level range', () => {
    buildFullPage(2)
    actions.insertNote(0, 0, makeNote(60, 2, 'a'))
    expect(actions.setPitch('a', 62).ok).toBe(true)
    expect(actions.setPitch('a', 79)).toEqual({ ok: false, reason: 'invalid' })
    expect(actions.setPitch('a', 63)).toEqual({ ok: false, reason: 'invalid' })
    buildFullPage(3)
    actions.insertNote(0, 0, makeNote(60, 2, 'b'))
    expect(actions.setPitch('b', 79).ok).toBe(true)
  })
  it('bead slots only take writable pitches', () => {
    buildFullPage(1)
    expect(actions.setBeadSlot(0, 64).ok).toBe(true)
    expect(actions.setBeadSlot(1, 61)).toEqual({ ok: false, reason: 'invalid' })
    expect(actions.setBeadSlot(1, 79)).toEqual({ ok: false, reason: 'invalid' })
    expect(actions.setBeadSlot(1, null).ok).toBe(true)
  })
})

describe('page id', () => {
  it('new pages get new ids; loadPage can set a saved id', () => {
    const first = actions.getState().pageId
    actions.newPage()
    expect(actions.getState().pageId).not.toBe(first)
    const page = {
      title: 'x',
      level: 2 as const,
      bpm: 80,
      piece: createPiece('2/4', 4),
    }
    actions.loadPage(page, 'saved-1')
    expect(actions.getState().pageId).toBe('saved-1')
    expect(actions.getState().title).toBe('x')
  })
})

describe('measure selection and clipboard belong to one page', () => {
  it('clear on page/level change and when the measures disappear', async () => {
    const { getPrefs, setPrefs } = await import('@/shared/settings/prefs')
    buildFullPage(2)
    setPrefs({ fromMeasure: 1, toMeasure: null })
    actions.newPage()
    expect(getPrefs().fromMeasure).toBeNull()
    buildFullPage(2)
    actions.insertNote(0, 0, makeNote(60, 2))
    actions.copyMeasure(0)
    actions.setLevel(1)
    expect(actions.pasteMeasure(0).ok).toBe(false)
  })
  it('stepNote moves by one white key and refuses at the range edge', () => {
    buildFullPage(2)
    actions.insertNote(0, 0, makeNote(64, 2, 'n'))
    expect(actions.stepNote('n', 1).ok).toBe(true)
    expect(actions.getState().piece.measures[0]?.[0]?.midi).toBe(65)
    actions.setPitch('n', 72)
    expect(actions.stepNote('n', 1).ok).toBe(false)
  })
})
