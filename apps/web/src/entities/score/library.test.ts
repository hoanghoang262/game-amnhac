import { SCORE_KEY_PREFIX, SCORE_LIBRARY_KEY, STORAGE_KEY } from '@vonhac/contracts'
import { insertScoreNote } from '@vonhac/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { showToast } from '@/shared/lib/toast'
import {
  addAndOpen,
  getLibrary,
  initLibrary,
  newBlankScore,
  newFromPreset,
  openStored,
  removeStored,
  saveNow,
  startAutosave,
} from './library'
import { byNewest, type KV, readIndex, readScore } from './persistence'
import { BLANK_ASSEMBLY, commit, getEditor } from './store'

vi.mock('@/shared/lib/toast', () => ({ showToast: vi.fn() }))

const data = new Map<string, string>()
const kv: KV = {
  getItem: (k) => data.get(k) ?? null,
  setItem: (k, v) => void data.set(k, v),
  removeItem: (k) => void data.delete(k),
}
let clock = 1_000
let seed = 0
let full = false
const kv2: KV = {
  ...kv,
  setItem: (k, v) => {
    if (full && k.startsWith(SCORE_KEY_PREFIX)) throw new Error('QuotaExceededError')
    data.set(k, v)
  },
}
const env = { kv: kv2, now: () => clock, seed: () => ++seed }

const oldLibrary = (pages: unknown[]) => JSON.stringify({ version: 1, currentId: 'p2', pages })
const v2Page = (title: string) => ({
  kind: 'vo-nhac-sang-tao',
  version: 2,
  title,
  level: 2,
  timeSig: '2/4',
  bpm: 100,
  measures: [[{ p: 60, d: 2 }], [], [], []],
  build: { clefs: [true], sig: true, end: true },
})

beforeEach(() => {
  full = false
  vi.mocked(showToast).mockClear()
  data.clear()
  clock = 1_000
  seed = 0
})

describe('score library', () => {
  it('an empty storage starts with one fresh 4-bar blank Lớp 1 score, saved and current', () => {
    initLibrary(env)
    const idx = getLibrary()
    expect(idx.items).toHaveLength(1)
    expect(idx.currentId).toBe(getEditor().id)
    expect(getEditor().score.preset).toBe('lop1')
    expect(getEditor().score.melody.bars).toHaveLength(4)
    expect(getEditor().score.rhythm).toHaveLength(0)
    expect(getEditor().assembly).toEqual(BLANK_ASSEMBLY)
    expect(data.has(`${SCORE_KEY_PREFIX}${getEditor().id}`)).toBe(true)
    expect(readIndex(kv).migrated).toBe(true)
  })

  it('newBlankScore and newFromPreset open a fresh 4-bar blank white sheet with BLANK_ASSEMBLY', () => {
    initLibrary(env)
    const id1 = newBlankScore('Trang chưa đặt tên')
    expect(getEditor().id).toBe(id1)
    expect(getEditor().score.title).toBe('Trang chưa đặt tên')
    expect(getEditor().score.melody.bars).toHaveLength(4)
    expect(getEditor().score.rhythm).toHaveLength(0)
    expect(getEditor().assembly).toEqual(BLANK_ASSEMBLY)

    const id2 = newFromPreset('lop2')
    expect(getEditor().id).toBe(id2)
    expect(getEditor().score.preset).toBe('lop2')
    expect(getEditor().score.melody.bars).toHaveLength(4)
    expect(getEditor().assembly).toEqual(BLANK_ASSEMBLY)
  })

  it('imports the old notebook pages once (v2 -> v3) and keeps the old key untouched', () => {
    const old = oldLibrary([
      { id: 'p1', updatedAt: 10, data: v2Page('Một') },
      { id: 'p2', updatedAt: 20, data: v2Page('Hai') },
      { id: 'p3', updatedAt: 30, data: { junk: true } },
    ])
    data.set(STORAGE_KEY, old)
    initLibrary(env)
    expect(getLibrary().items.map((i) => i.title)).toEqual(['Một', 'Hai'])
    expect(getEditor().score.title).toBe('Hai') // the old current page
    expect(getEditor().score.melody.bars[0]).toEqual([{ p: 60, d: 4 }]) // ticks x2
    expect(data.get(STORAGE_KEY)).toBe(old)
    initLibrary(env) // a second session does not import again
    expect(getLibrary().items).toHaveLength(2)
  })

  it('a broken index or score never throws; the next readable score opens', () => {
    data.set(SCORE_LIBRARY_KEY, '{not json')
    initLibrary(env)
    const first = getEditor().id
    data.set(`${SCORE_KEY_PREFIX}${first}`, '{"kind":"nope"}')
    initLibrary(env)
    expect(getEditor().id).not.toBe(first)
  })

  it('opening another score saves the open one only when it changed', () => {
    initLibrary(env)
    const a = getEditor().id
    clock = 2_000
    const b = addAndOpen({ ...getEditor().score, title: 'B' })
    const savedB = data.get(`${SCORE_KEY_PREFIX}${b}`)
    clock = 3_000
    expect(openStored(a)).toBeNull()
    expect(data.get(`${SCORE_KEY_PREFIX}${b}`)).toBe(savedB)
    expect(byNewest(getLibrary().items).map((i) => i.id)).toEqual([b, a])
  })

  it('autosave writes the open score after a change and on stop', () => {
    const events = { addEventListener: () => {}, removeEventListener: () => {} }
    vi.stubGlobal('window', events)
    vi.stubGlobal('document', { ...events, visibilityState: 'visible' })
    initLibrary(env)
    const stop = startAutosave(10_000)
    const r = insertScoreNote(getEditor().score, 0, 0, { p: 64, d: 4 })
    if (!r.ok) throw new Error(r.reason)
    clock = 5_000
    commit(r.score)
    const stored = () => {
      const s = readScore(kv, getEditor().id)
      return s?.ok ? s.score.melody.bars[0] : null
    }
    expect(stored()).toEqual([])
    stop() // flushes the pending save
    vi.unstubAllGlobals()
    expect(stored()).toEqual([{ p: 64, d: 4 }])
    expect(getLibrary().items[0]?.updatedAt).toBe(5_000)
  })

  it('removing the open score opens the newest other one', () => {
    initLibrary(env)
    const a = getEditor().id
    clock = 2_000
    const b = addAndOpen({ ...getEditor().score, title: 'B' })
    removeStored(b)
    expect(getEditor().id).toBe(a)
    expect(data.has(`${SCORE_KEY_PREFIX}${b}`)).toBe(false)
    expect(getLibrary().items.map((i) => i.id)).toEqual([a])
    expect(saveNow()).toBe(true)
  })

  it('newest first; equal times put the later insertion first', () => {
    const items = [
      { id: 'x', title: '', preset: 'lop1' as const, updatedAt: 5 },
      { id: 'y', title: '', preset: 'lop1' as const, updatedAt: 9 },
      { id: 'z', title: '', preset: 'lop1' as const, updatedAt: 5 },
    ]
    expect(byNewest(items).map((i) => i.id)).toEqual(['y', 'z', 'x'])
  })

  it('storage full: a new score opens but is not listed; the warning repeats, at most every 10 s', () => {
    initLibrary(env)
    const before = getLibrary().items.length
    full = true
    clock = 100_000
    const id = addAndOpen({ ...getEditor().score, title: 'Không lưu được' })
    expect(getEditor().id).toBe(id)
    expect(getLibrary().items.map((i) => i.id)).not.toContain(id)
    expect(getLibrary().items).toHaveLength(before)
    expect(showToast).toHaveBeenCalledTimes(1)
    clock = 105_000
    addAndOpen(getEditor().score)
    expect(showToast).toHaveBeenCalledTimes(1) // debounced
    clock = 120_000
    addAndOpen(getEditor().score)
    expect(showToast).toHaveBeenCalledTimes(2) // and again later
    // space again: the next save lists the open score
    full = false
    expect(saveNow()).toBe(true)
    expect(getLibrary().items.map((i) => i.id)).toContain(getEditor().id)
  })
})
