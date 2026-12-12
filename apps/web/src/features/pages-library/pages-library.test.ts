import { parsePage, serializePage } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import { emptyLibrary } from '@/shared/storage/library'
import { EXAMPLES } from './examples'
import { entryToPage, removePage, renamePage, setCurrent, sortedPages, upsertPage } from './library'

const page = EXAMPLES[2]?.page
if (!page) throw new Error('example')

describe('examples', () => {
  it('are valid pages, one per level, titled "Bài mẫu"', () => {
    expect(EXAMPLES.map((e) => e.page.level)).toEqual([1, 2, 3])
    for (const e of EXAMPLES) {
      expect(e.page.title.startsWith('Bài mẫu: ')).toBe(true)
      expect(parsePage(JSON.parse(serializePage(e.page))).ok).toBe(true)
    }
  })
  it('fill their measures exactly (no overflow, no gaps)', () => {
    const p = EXAMPLES[2]?.page.piece
    expect(p?.measures.map((m) => m.reduce((s, n) => s + n.ticks, 0))).toEqual([6, 6, 6, 6])
    const l2 = EXAMPLES[1]?.page.piece
    expect(l2?.measures.map((m) => m.reduce((s, n) => s + n.ticks, 0))).toEqual([4, 4, 4, 4])
  })
})

describe('library operations', () => {
  it('upsert replaces by id and keeps others', () => {
    let lib = upsertPage(emptyLibrary(), 'p1', page, 1)
    lib = upsertPage(lib, 'p2', page, 2)
    lib = upsertPage(lib, 'p1', { ...page, title: 'Mới' }, 3)
    expect(lib.pages.map((p) => [p.id, p.title])).toEqual([
      ['p1', 'Mới'],
      ['p2', page.title],
    ])
    expect(sortedPages(lib).map((p) => p.id)).toEqual(['p1', 'p2'])
  })
  it('rename updates the stored data too; blank names are ignored', () => {
    let lib = upsertPage(emptyLibrary(), 'p1', page, 1)
    lib = renamePage(lib, 'p1', '  Bài của em ', 5)
    const e = lib.pages[0]
    expect(e?.title).toBe('Bài của em')
    expect(e && entryToPage(e)?.title).toBe('Bài của em')
    expect(renamePage(lib, 'p1', '   ', 6)).toBe(lib)
  })
  it('delete clears currentId when it was the open page', () => {
    let lib = upsertPage(emptyLibrary(), 'p1', page, 1)
    lib = upsertPage(lib, 'p2', page, 2)
    expect(removePage(lib, 'p2').currentId).toBeNull()
    expect(removePage(lib, 'p1').currentId).toBe('p2')
    expect(setCurrent(lib, 'p1').currentId).toBe('p1')
  })
})
