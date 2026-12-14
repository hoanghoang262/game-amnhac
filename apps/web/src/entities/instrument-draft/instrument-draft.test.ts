import {
  INSTRUMENT_DRAFT_KEY,
  SCORE_KEY_PREFIX,
  SCORE_LIBRARY_KEY,
  toStoredScore,
} from '@vonhac/contracts'
import { newScoreFromPreset, setPickup } from '@vonhac/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyLiveMelodyRecording,
  applyLivePercRecording,
  clearDraft,
  commitDraft,
  createFreshDraftScore,
  type DraftKV,
  deleteDraftTarget,
  draftHasContent,
  flushInstrumentDraftSave,
  getInstrumentDraft,
  initInstrumentDraft,
  placeDraftNoteAt,
  redoDraft,
  setDraftKey,
  setDraftPlayMode,
  setDraftSurface,
  setDraftTimeSig,
  setDraftTool,
  stepWriteMidi,
  stepWritePercHit,
  stepWriteRest,
  undoDraft,
} from './index'

function makeMemoryKv(initial: Record<string, string> = {}): DraftKV & {
  store: Map<string, string>
} {
  const store = new Map<string, string>(Object.entries(initial))
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v)
    },
    removeItem: (k) => {
      store.delete(k)
    },
  }
}

describe('entities/instrument-draft isolated store & persistence', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('initializes a clean 4-bar 2/4 C-major draft with pickupTicks 0 and 1 trong row', () => {
    const kv = makeMemoryKv()
    initInstrumentDraft({ kv, delayMs: 100 })
    const s = getInstrumentDraft()
    expect(s.score.timeSig).toBe('2/4')
    expect(s.score.key).toBe('C')
    expect(s.score.pickupTicks).toBe(0)
    expect(s.score.melody.bars).toHaveLength(4)
    expect(s.score.rhythm).toHaveLength(1)
    expect(s.score.rhythm[0]?.instrument).toBe('trong')
    expect(s.playMode).toBe('step')
    expect(s.tool).toEqual({ base: 4, dot: false, rest: false })
    expect(s.activeSurface).toBe('piano')
    expect(draftHasContent()).toBe(false)
  })

  it('step-writes full 48..84 range including G3(55), C3(48), C6(84), F#4(66) and autosaves ONLY to INSTRUMENT_DRAFT_KEY', () => {
    const sentinelLib = JSON.stringify({ version: 1, currentId: 'song-1', items: [] })
    const sentinelSong = JSON.stringify({ sentinel: true })
    const kv = makeMemoryKv({
      [SCORE_LIBRARY_KEY]: sentinelLib,
      [`${SCORE_KEY_PREFIX}song-1`]: sentinelSong,
    })
    initInstrumentDraft({ kv, delayMs: 120 })

    expect(stepWriteMidi(55)).toBe(true) // G3
    expect(stepWriteMidi(48)).toBe(true) // C3
    expect(stepWriteMidi(84)).toBe(true) // C6
    expect(stepWriteMidi(66)).toBe(true) // F#4

    const notes = getInstrumentDraft().score.melody.bars.flat()
    expect(notes.map((n) => ({ p: n.p, acc: n.acc }))).toEqual([
      { p: 55, acc: undefined },
      { p: 48, acc: undefined },
      { p: 84, acc: undefined },
      { p: 65, acc: 'sharp' },
    ])
    expect(draftHasContent()).toBe(true)

    // Debounced autosave writes only to INSTRUMENT_DRAFT_KEY
    expect(kv.store.has(INSTRUMENT_DRAFT_KEY)).toBe(false)
    vi.advanceTimersByTime(150)
    expect(kv.store.has(INSTRUMENT_DRAFT_KEY)).toBe(true)

    // Library keys remain 100% untouched
    expect(kv.store.get(SCORE_LIBRARY_KEY)).toBe(sentinelLib)
    expect(kv.store.get(`${SCORE_KEY_PREFIX}song-1`)).toBe(sentinelSong)

    // Re-hydrating from KV restores all 4 recorded notes intact
    initInstrumentDraft({ kv, delayMs: 120 })
    const restored = getInstrumentDraft().score.melody.bars.flat()
    expect(restored.map((n) => ({ p: n.p, acc: n.acc }))).toEqual([
      { p: 55, acc: undefined },
      { p: 48, acc: undefined },
      { p: 84, acc: undefined },
      { p: 65, acc: 'sharp' },
    ])
  })

  it('enforces pickupTicks: 0 on commitDraft and on hydrated storage payloads (M5)', () => {
    const base = newScoreFromPreset('lop1', { bars: 2, timeSig: '2/4' })
    const withPickup = setPickup(base, 4)
    expect(withPickup.ok).toBe(true)
    if (!withPickup.ok) return

    const kv = makeMemoryKv({
      [INSTRUMENT_DRAFT_KEY]: JSON.stringify(toStoredScore(withPickup.score)),
    })
    initInstrumentDraft({ kv, delayMs: 50 })
    expect(getInstrumentDraft().score.pickupTicks).toBe(0)

    commitDraft(withPickup.score)
    expect(getInstrumentDraft().score.pickupTicks).toBe(0)
    expect(flushInstrumentDraftSave()).toBe(true)
  })

  it('recovers cleanly from corrupt localStorage payload without touching library keys', () => {
    const sentinelLib = JSON.stringify({ version: 1, currentId: null, items: [] })
    const kv = makeMemoryKv({
      [INSTRUMENT_DRAFT_KEY]: '{not valid json!!!',
      [SCORE_LIBRARY_KEY]: sentinelLib,
    })
    initInstrumentDraft({ kv, delayMs: 50 })
    expect(getInstrumentDraft().score.melody.bars).toHaveLength(4)
    expect(getInstrumentDraft().score.pickupTicks).toBe(0)
    expect(kv.store.get(SCORE_LIBRARY_KEY)).toBe(sentinelLib)
    // Corrupt storage entry was overwritten with a valid StoredScore
    const rewritten = JSON.parse(kv.store.get(INSTRUMENT_DRAFT_KEY) ?? '{}')
    expect(rewritten.pickupTicks ?? 0).toBe(0)
    expect(rewritten.version).toBe(5)
  })

  it('supports isolated undo/redo, percussion step-insert, live quantize, delete, and clear', () => {
    const kv = makeMemoryKv()
    initInstrumentDraft({ kv, delayMs: 50 })

    setDraftTimeSig('4/4')
    expect(getInstrumentDraft().score.timeSig).toBe('4/4')
    setDraftKey('G')
    expect(getInstrumentDraft().score.key).toBe('G')

    // In G major, F#4 (66) is diatonic (no explicit acc), F4 (65) gets 'natural'
    stepWriteMidi(66)
    stepWriteMidi(65)
    const gNotes = getInstrumentDraft().score.melody.bars[0] ?? []
    expect(gNotes[0]).toMatchObject({ p: 65 })
    expect(gNotes[0]?.acc).toBeUndefined()
    expect(gNotes[1]).toMatchObject({ p: 65, acc: 'natural' })

    // Delete target removes selected/last note; Undo brings it back
    expect(deleteDraftTarget()).toBe(true)
    expect(getInstrumentDraft().score.melody.bars[0]).toHaveLength(1)
    expect(undoDraft()).toBe(true)
    expect(getInstrumentDraft().score.melody.bars[0]).toHaveLength(2)
    expect(redoDraft()).toBe(true)
    expect(getInstrumentDraft().score.melody.bars[0]).toHaveLength(1)

    // Rest & direct staff placement
    setDraftTool({ base: 2, dot: false, rest: false })
    expect(stepWriteRest()).toBe(true)
    expect(placeDraftNoteAt(1, 0, 60, 4)).toBe(true)

    // Percussion mode auto-reuses empty trong row and adds thanh-phach row
    setDraftSurface('percussion')
    setDraftPlayMode('step')
    expect(stepWritePercHit('trong')).toBe(true)
    expect(stepWritePercHit('thanh-phach')).toBe(true)
    expect(getInstrumentDraft().score.rhythm.map((r) => r.instrument)).toEqual([
      'trong',
      'thanh-phach',
    ])

    // Live quantize melody & percussion
    setDraftSurface('piano')
    expect(
      applyLiveMelodyRecording(
        [
          { midi: 60, onMs: 0, offMs: 300 },
          { midi: 64, onMs: 600, offMs: 900 },
        ],
        0,
      ),
    ).toBe(true)
    expect(getInstrumentDraft().score.melody.bars[0]?.some((n) => n.p === 60)).toBe(true)

    const percMap = new Map<'trong', { onMs: number }[]>([['trong', [{ onMs: 0 }, { onMs: 600 }]]])
    expect(applyLivePercRecording(percMap, 0)).toBe(true)
    expect(getInstrumentDraft().score.rhythm[0]?.bars[0]?.some((h) => !h.rest)).toBe(true)

    // Clear draft is undoable
    clearDraft()
    expect(draftHasContent()).toBe(false)
    expect(undoDraft()).toBe(true)
    expect(draftHasContent()).toBe(true)

    // Fresh score helper produces independent instances
    const a = createFreshDraftScore()
    const b = createFreshDraftScore()
    expect(a).not.toBe(b)
  })
})
