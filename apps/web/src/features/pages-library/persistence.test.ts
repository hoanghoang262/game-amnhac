import { beforeEach, describe, expect, it, vi } from 'vitest'
import { actions } from '@/entities/page'
import { buildFullPage } from '@/entities/page/testing'
import { loadLibrary, STORAGE_KEY } from '@/shared/storage/library'
import { EXAMPLES } from './examples'
import { openPage, restoreLastPage, saveNow, switchLevel } from './persistence'

const data = new Map<string, string>()
const fake = {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
}

beforeEach(() => {
  data.clear()
  vi.stubGlobal('window', { localStorage: fake })
  restoreLastPage() // loads the (empty) library
  actions.newPage()
})

const lib = () => loadLibrary(fake)
const beads = () =>
  actions
    .getState()
    .piece.measures.flat()
    .filter((n) => n.midi !== null).length

describe('a page belongs to one level', () => {
  it('switching level keeps the old page intact and starts a blank page of the new level', () => {
    buildFullPage(1)
    actions.setBeadSlot(0, 60)
    actions.setBeadSlot(1, 64)
    const l1Id = actions.getState().pageId
    switchLevel(2)
    const s = actions.getState()
    expect(s.level).toBe(2)
    expect(s.pageId).not.toBe(l1Id)
    expect(s.title).toBe('Trang không tên')
    saveNow()
    const entry = lib().pages.find((p) => p.id === l1Id)
    expect(entry?.level).toBe(1)
    const measures =
      (entry?.data as { measures: { p: number | null }[][] } | undefined)?.measures ?? []
    expect(measures.flat().filter((n) => n.p !== null).length).toBe(2)
  })
  it('switching back reopens the most recent saved page of that level', () => {
    buildFullPage(1)
    actions.setBeadSlot(0, 60)
    const l1Id = actions.getState().pageId
    switchLevel(3)
    switchLevel(1)
    expect(actions.getState().pageId).toBe(l1Id)
    expect(beads()).toBe(1)
  })
  it('an untouched blank page is not saved, so nothing is overwritten by switching around', () => {
    switchLevel(2)
    switchLevel(3)
    expect(lib().pages.length).toBe(0)
  })
  it('a restored page keeps its level and content after a "reload"', () => {
    buildFullPage(1)
    actions.setBeadSlot(3, 67)
    switchLevel(2)
    restoreLastPage()
    expect(actions.getState().level).toBe(1)
    expect(beads()).toBe(1)
    expect(data.has(STORAGE_KEY)).toBe(true)
  })
})

describe('examples', () => {
  it('open as an own copy titled "(bản của em)" and are not saved until edited', () => {
    const ex = EXAMPLES[1]
    if (!ex) throw new Error('example')
    openPage(ex.page, false)
    expect(actions.getState().title).toBe('Bài mẫu: Bước chân nhỏ (bản của em)')
    saveNow()
    expect(lib().pages.length).toBe(0)
    actions.setBpm(100)
    saveNow()
    expect(lib().pages.length).toBe(1)
    expect(lib().pages[0]?.title.endsWith('(bản của em)')).toBe(true)
  })
})
