import type { SavedEntry } from '@vonhac/contracts'
import { createPiece, insertNote, makeNote, toStored } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import { emptyLibrary, type KV, loadLibrary, STORAGE_KEY, saveLibrary } from './library'

function fakeKV(initial?: string): KV & { data: Map<string, string> } {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(STORAGE_KEY, initial)
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

function goodEntry(): SavedEntry {
  let piece = createPiece('2/4', 4)
  const r = insertNote(piece, 0, 0, makeNote(60, 2))
  if (!r.ok) throw new Error('setup')
  piece = r.piece
  const data = toStored({ title: 'Bài thử', level: 2, bpm: 80, piece })
  return { id: 'p1', title: 'Bài thử', level: 2, updatedAt: 1000, data }
}

describe('library storage adapter', () => {
  it('round-trips through storage', () => {
    const kv = fakeKV()
    const lib = { ...emptyLibrary(), currentId: 'p1', pages: [goodEntry()] }
    expect(saveLibrary(kv, lib)).toBe(true)
    const back = loadLibrary(kv)
    expect(back.currentId).toBe('p1')
    expect(back.pages.length).toBe(1)
    expect(back.pages[0]?.title).toBe('Bài thử')
    expect(back.pages[0]?.broken).toBeUndefined()
  })
  it('survives garbage, bad entries and newer versions', () => {
    expect(loadLibrary(fakeKV('not json')).pages).toEqual([])
    expect(loadLibrary(fakeKV('{"version":99,"pages":[]}')).pages).toEqual([])
    expect(loadLibrary(fakeKV('null')).pages).toEqual([])
    const bad = JSON.stringify({
      version: 1,
      currentId: 'x',
      pages: [{ id: 'x', updatedAt: 1, data: { nope: 1 } }, 5],
    })
    const lib = loadLibrary(fakeKV(bad))
    // nothing the child saved is ever dropped: unreadable entries are kept raw and marked broken
    expect(lib.pages.length).toBe(2)
    expect(lib.pages.every((p) => p.broken)).toBe(true)
    expect(lib.pages[0]?.data).toEqual({ nope: 1 })
    // a saved library round-trips the broken entries untouched
    const kv = fakeKV('')
    saveLibrary(kv, lib)
    expect(loadLibrary(kv).pages.length).toBe(2)
  })
  it('keeps the raw text of an unreadable library under a backup key', () => {
    const store = new Map<string, string>()
    const kv: KV = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) }
    store.set(STORAGE_KEY, 'not json')
    expect(loadLibrary(kv).pages).toEqual([])
    expect(store.get(`${STORAGE_KEY}:backup`)).toBe('not json')
  })
  it('reports a full storage', () => {
    const kv: KV = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceeded')
      },
    }
    expect(saveLibrary(kv, emptyLibrary())).toBe(false)
  })
})
