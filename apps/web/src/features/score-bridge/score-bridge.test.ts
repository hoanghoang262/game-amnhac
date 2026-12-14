import {
  addBookPage,
  addDecorStroke,
  insertScoreNote,
  newScoreFromPreset,
  setKey,
  setPickup,
  setTranspose,
} from '@vonhac/core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  commitDraft,
  type DraftKV,
  getInstrumentDraft,
  initInstrumentDraft,
  setDraftKey,
  setDraftSurface,
  stepWriteMidi,
  stepWritePercHit,
  undoDraft,
} from '@/entities/instrument-draft'
import { getEditor, initLibrary, loadScore, undo } from '@/entities/score'
import * as confirmMod from '@/shared/lib/confirm'
import * as toastMod from '@/shared/lib/toast'
import {
  appendDraftToOpenSong,
  BridgeMenu,
  copyOpenSongToDraft,
  createNewSongFromDraft,
  mergeDraftIntoOpenSongPart,
} from './index'

function makeKv(): DraftKV & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
}

describe('features/score-bridge explicit non-destructive bridge (M4 + M5)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    const libKv = makeKv()
    const draftKv = makeKv()
    initLibrary({ kv: libKv, now: () => 1_700_000_000_000, seed: () => 42 })
    initInstrumentDraft({ kv: draftKv, delayMs: 50 })
  })

  it('(a) creates a new standalone song in Vở Sáng Tác without clobbering the previous song and strips empty default rhythm rows', () => {
    const originalId = getEditor().id
    const openCompose = vi.fn()

    stepWriteMidi(60)
    stepWriteMidi(64)
    const res = createNewSongFromDraft(openCompose)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.id).not.toBe(originalId)
    expect(getEditor().id).toBe(res.id)
    expect(getEditor().score.melody.bars[0]?.map((n) => n.p)).toEqual([60, 64])
    // Empty default trong row must NOT be copied
    expect(getEditor().score.rhythm).toHaveLength(0)
    expect(openCompose).toHaveBeenCalledTimes(1)
  })

  it('(b) appends draft as a new phrase with C->G F-natural respelling and 1-step Undo in Sáng tác', () => {
    const base = setKey(newScoreFromPreset('lop1', { bars: 2, timeSig: '2/4', rhythmRows: 0 }), 'G')
    const r0 = insertScoreNote(base, 0, 0, { p: 67, d: 4 })
    expect(r0.ok).toBe(true)
    if (!r0.ok) return
    loadScore(r0.score, 'song-g')

    // Draft is in C major with F4 (65) -> must respell to F natural (acc: 'natural') in G major!
    setDraftKey('C')
    stepWriteMidi(65) // F4 natural in C
    stepWriteMidi(66) // F#4 in C -> diatonic F (no acc) in G!

    const openCompose = vi.fn()
    const res = appendDraftToOpenSong(openCompose)
    expect(res.ok).toBe(true)
    expect(openCompose).toHaveBeenCalledTimes(1)

    const merged = getEditor().score
    expect(merged.melody.bars).toHaveLength(6) // 2 + 4
    expect(merged.melody.bars[2]?.[0]).toMatchObject({ p: 65, acc: 'natural' })
    expect(merged.melody.bars[2]?.[1]).toMatchObject({ p: 65 })
    expect(merged.melody.bars[2]?.[1]?.acc).toBeUndefined()
    // Empty default rhythm row was not copied
    expect(merged.rhythm).toHaveLength(0)

    // 1 Undo step restores exact original song!
    undo()
    expect(getEditor().score.melody.bars).toHaveLength(2)
  })

  it('(M4) refuses whole transfer and toasts outOfRangeCount when respell pushes notes outside 48..84', () => {
    const toastSpy = vi.spyOn(toastMod, 'showToast')
    const target = newScoreFromPreset('lop1', { bars: 2, timeSig: '2/4', rhythmRows: 0 })
    loadScore(target, 'song-c')

    // Draft has transpose +2 and C6 (84) -> sounding 86 -> out of range!
    stepWriteMidi(84)
    stepWriteMidi(84)
    commitDraft(setTranspose(getInstrumentDraft().score, 2))

    const res = appendDraftToOpenSong()
    expect(res).toEqual({ ok: false, reason: 'range', outOfRangeCount: 2 })
    expect(toastSpy).toHaveBeenCalledWith(
      '2 nốt ngoài tầm vở — không thể chuyển',
      expect.any(Number),
    )
    // Open song is 100% untouched
    expect(getEditor().score.melody.bars).toHaveLength(2)
    expect(getEditor().score.melody.bars.flat()).toHaveLength(0)
  })

  it('(c) merges draft as parallel melodic or percussion part with fresh IDs and 1-step Undo', () => {
    const target = newScoreFromPreset('lop1', { bars: 2, timeSig: '2/4', rhythmRows: 1 })
    loadScore(target, 'song-part')

    setDraftSurface('sao')
    stepWriteMidi(72)
    const res1 = mergeDraftIntoOpenSongPart()
    expect(res1.ok).toBe(true)
    expect(getEditor().score.extraMelodies).toHaveLength(1)
    expect(getEditor().score.extraMelodies[0]?.instrument).toBe('sao')
    const newId = getEditor().score.extraMelodies[0]?.id as string
    expect(getEditor().score.volumes.rows[newId]).toBeDefined()

    undo()
    expect(getEditor().score.extraMelodies).toHaveLength(0)

    setDraftSurface('percussion')
    stepWritePercHit('thanh-phach')
    const res2 = mergeDraftIntoOpenSongPart()
    expect(res2.ok).toBe(true)
    expect(getEditor().score.rhythm).toHaveLength(2)
    const ids = getEditor().score.rhythm.map((r) => r.id)
    expect(new Set(ids).size).toBe(2) // Fresh unique IDs!
  })

  it('(d) copies open song to draft stripping bookPages/decor and pickupTicks: 0 with confirm & undo (M5)', async () => {
    let song = newScoreFromPreset('lop1', { bars: 2, timeSig: '2/4', rhythmRows: 0 })
    const p = setPickup(song, 4)
    expect(p.ok).toBe(true)
    if (!p.ok) return
    song = p.score
    const n = insertScoreNote(song, 1, 0, { p: 69, d: 4 })
    expect(n.ok).toBe(true)
    if (!n.ok) return
    song = n.score
    const s = addDecorStroke(song, {
      id: 'st1',
      color: '#111111',
      width: 3,
      points: [
        [10, 10],
        [20, 20],
      ],
    })
    expect(s.ok).toBe(true)
    if (!s.ok) return
    song = s.score
    const bp = addBookPage(song, { title: 'Trang vẽ' })
    expect(bp.ok).toBe(true)
    if (!bp.ok) return
    song = bp.score
    loadScore(song, 'song-rich')

    // Put content in draft so confirmation is requested
    stepWriteMidi(60)
    const confirmSpy = vi.spyOn(confirmMod, 'askConfirm').mockResolvedValue(true)

    const ok = await copyOpenSongToDraft()
    expect(ok).toBe(true)
    expect(confirmSpy).toHaveBeenCalledTimes(1)

    const draft = getInstrumentDraft().score
    expect(draft.pickupTicks).toBe(0)
    expect(draft.bookPages).toHaveLength(0)
    expect(draft.decor.strokes).toHaveLength(0)
    expect(draft.melody.bars[0]?.[0]?.p).toBe(69)

    // Ctrl+Z in Nhạc cụ restores the previous draft!
    expect(undoDraft()).toBe(true)
    expect(getInstrumentDraft().score.melody.bars[0]?.[0]?.p).toBe(60)
  })

  it('renders BridgeMenu trigger with zero OS emojis', () => {
    const html = renderToStaticMarkup(createElement(BridgeMenu))
    expect(html).toContain('Đưa vào Vở Sáng Tác')
    expect(/\p{Emoji_Presentation}|\uFE0F/u.test(html)).toBe(false)
    expect(html).not.toContain('↗')
    expect(html).not.toContain('▶')
  })
})
