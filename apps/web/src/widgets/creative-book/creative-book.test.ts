import { addBookPage, addBookStroke, insertNoteOnTrack, newCreativeScore } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import { commit, getEditor, loadScore, redo, undo } from '@/entities/score'
import {
  ensureArtHistorySync,
  getArtStudio,
  resetArtStudio,
  setActiveBookPage,
  setSpreadMode,
} from '@/features/art-studio'
import { playPageFlipSound } from './pageFlipSound'

describe('creative-book history sync (M7 undo-reveals) & page-flip sound', () => {
  it('auto-flips on undo/redo to reveal the changed surface and resets to music on song load', () => {
    ensureArtHistorySync()
    resetArtStudio()

    const base = newCreativeScore({ title: 'Bài thử nghiệm' })
    loadScore(base, 'song-a')
    expect(getArtStudio().activePage).toBe('music')

    // 1. Add a note on music page
    const nRes = insertNoteOnTrack(getEditor().score, 'melody', 0, 0, { p: 64, d: 4 })
    expect(nRes.ok).toBe(true)
    if (nRes.ok) commit(nRes.score)

    // 2. Add an art page and flip to it
    const pRes = addBookPage(getEditor().score, { id: 'art-1', title: 'Trang vẽ 1' })
    expect(pRes.ok).toBe(true)
    if (pRes.ok) commit(pRes.score)
    setActiveBookPage('art-1', { animate: false })
    expect(getArtStudio().activePage).toBe('art-1')

    // 3. Draw a stroke on art-1
    const sRes = addBookStroke(getEditor().score, 'art-1', {
      id: 'st-1',
      brush: 'pen',
      color: '#e53935',
      width: 8,
      points: [
        [100, 100],
        [250, 150],
      ],
    })
    expect(sRes.ok).toBe(true)
    if (sRes.ok) commit(sRes.score)

    // 4. Flip back to music, then undo -> M7 must reveal 'art-1' where the stroke was undone!
    setActiveBookPage('music', { animate: false })
    expect(getArtStudio().activePage).toBe('music')
    undo()
    expect(getArtStudio().activePage).toBe('art-1')
    expect(getEditor().score.bookPages[0]?.strokes).toHaveLength(0)

    // 5. Undo again -> removes art-1 -> M7 reveals 'music'
    undo()
    expect(getArtStudio().activePage).toBe('music')
    expect(getEditor().score.bookPages).toHaveLength(0)

    // 6. Redo -> restores art-1 -> M7 reveals 'art-1'
    redo()
    expect(getArtStudio().activePage).toBe('art-1')
    expect(getEditor().score.bookPages).toHaveLength(1)

    // 7. Spread mode stays open cleanly & song load resets to music + spreadMode: false
    setSpreadMode(true, 'art-1')
    expect(getArtStudio().spreadMode).toBe(true)
    loadScore(newCreativeScore({ title: 'Bài khác' }), 'song-b')
    expect(getArtStudio().activePage).toBe('music')
    expect(getArtStudio().spreadMode).toBe(false)
  })

  it('safely no-ops playPageFlipSound in headless environments without AudioContext', () => {
    expect(() => playPageFlipSound('next')).not.toThrow()
    expect(() => playPageFlipSound('prev')).not.toThrow()
  })
})
