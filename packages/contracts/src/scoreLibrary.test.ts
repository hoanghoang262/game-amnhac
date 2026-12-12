import { describe, expect, it } from 'vitest'
import { emptyScoreLibrary, isScoreId, parseScoreLibraryIndex } from './scoreLibrary'

describe('parseScoreLibraryIndex', () => {
  it('reads a valid index and keeps the current id', () => {
    const idx = parseScoreLibraryIndex({
      version: 1,
      currentId: 'b2',
      migrated: true,
      items: [
        { id: 'b1', title: 'Một', preset: 'lop2', updatedAt: 5 },
        { id: 'b2', title: 'Hai', preset: 'lop3', updatedAt: 9 },
      ],
    })
    expect(idx.currentId).toBe('b2')
    expect(idx.migrated).toBe(true)
    expect(idx.items.map((i) => i.id)).toEqual(['b1', 'b2'])
    expect(idx.items[1]?.preset).toBe('lop3')
  })

  it('drops malformed and duplicate items, repairs fields, never throws', () => {
    const idx = parseScoreLibraryIndex({
      version: 1,
      currentId: 'gone',
      items: [
        null,
        { id: 'Bad Id' },
        { id: 'a', title: 7, preset: 'lop9', updatedAt: 'x' },
        { id: 'a', title: 'dup' },
      ],
    })
    expect(idx.currentId).toBeNull()
    expect(idx.items).toEqual([{ id: 'a', title: '', preset: 'lop1', updatedAt: 0 }])
  })

  it('unknown version or shape gives an empty index', () => {
    expect(parseScoreLibraryIndex({ version: 2, items: [] })).toEqual(emptyScoreLibrary())
    expect(parseScoreLibraryIndex('nope')).toEqual(emptyScoreLibrary())
    expect(parseScoreLibraryIndex([])).toEqual(emptyScoreLibrary())
  })

  it('ids are short lowercase slugs', () => {
    expect(isScoreId('b-1a2')).toBe(true)
    expect(isScoreId('')).toBe(false)
    expect(isScoreId('A')).toBe(false)
    expect(isScoreId('x'.repeat(41))).toBe(false)
  })
})
