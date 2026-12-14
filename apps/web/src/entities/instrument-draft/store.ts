import {
  type AccidentalKind,
  barCapacity,
  DEFAULT_VOLUME,
  type DraftSurface,
  isPercId,
  type KeySig,
  MAX_RHYTHM_ROWS,
  MAX_SCORE_BARS,
  type MelodyInstrument,
  type PercId,
  type RhythmHit,
  type RhythmRow,
  SCORE_DURATIONS,
  type Score,
  type ScoreNote,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addRhythmRow,
  barCount,
  clearRhythmHit,
  deleteScoreNote,
  type LiveNoteEvent,
  type LivePercEvent,
  lastUsedBar,
  normalize,
  placeNoteOnTrack,
  quantizeLiveNotes,
  type ScoreRefusal,
  type ScoreResult,
  setBpm,
  setKey,
  setMelodyInstrument,
  setRhythmHit,
  setRowInstrument,
  setTimeSig,
  spellMidi,
  startTicks,
  stepInsertNote,
  stepInsertPercHit,
} from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { showToast } from '@/shared/lib/toast'
import {
  createFreshDraftScore,
  type DraftKV,
  readInstrumentDraft,
  sanitizeDraftScore,
  writeInstrumentDraft,
} from './persistence'

/**
 * Isolated store for the `Nhạc cụ` playground draft (`INSTRUMENT_DRAFT_KEY = 'vonhac:dan:nhap:v1'`).
 * - Owns its own `Score v5` (always `pickupTicks: 0`), its own 100-step undo/redo history,
 *   play mode, note-value tool, erase toggle, active surface (`DraftSurface`), and selection.
 * - Schedules its own debounced `localStorage` autosave on every commit and flushes on
 *   `pagehide` / `visibilitychange` (A6 — completely independent of `App.tsx` and `entities/score`).
 */

export type DraftPlayMode = 'step' | 'live' | 'free'

export interface DraftTool {
  base: number
  dot: boolean
  rest: boolean
}

export type DraftSelection =
  | { kind: 'note'; bar: number; index: number }
  | { kind: 'hit'; row: string; bar: number; index: number }

export interface InstrumentDraftState {
  score: Score
  playMode: DraftPlayMode
  tool: DraftTool
  eraseMode: boolean
  activeSurface: DraftSurface
  selection: DraftSelection | null
  canUndo: boolean
  canRedo: boolean
  rev: number
}

export interface DraftCommitOptions {
  /** Record previous score in undo history (default true). */
  history?: boolean
  /** Selection after the change (default: kept if still valid). */
  select?: DraftSelection | null
}

const HISTORY = 100

/**
 * Bijective Vietnamese sound-word tags stored in `RhythmHit.syllable` so a single sequential
 * percussion rhythm row can carry all 8 classroom instruments (SGK p.28) cleanly through
 * Score v6 storage, Ring-0 layout, and real-time multi-timbre playback.
 */
export const PERC_HIT_TAGS: Record<PercId, string> = {
  trong: 'Tùng!',
  'thanh-phach': 'Cắc!',
  'song-loan': 'Cốc!',
  triangle: 'Keng!',
  tambourine: 'Xèng!',
  maracas: 'Xắc!',
  'vo-tay': 'Bốp!',
  'giam-chan': 'Thịch!',
}

const PERC_TAG_LOOKUP: ReadonlyMap<string, PercId> = new Map<string, PercId>([
  ['trong', 'trong'],
  ['tùng', 'trong'],
  ['tùng!', 'trong'],
  ['trống', 'trong'],
  ['thanh-phach', 'thanh-phach'],
  ['cắc', 'thanh-phach'],
  ['cắc!', 'thanh-phach'],
  ['thanh phách', 'thanh-phach'],
  ['song-loan', 'song-loan'],
  ['cốc', 'song-loan'],
  ['cốc!', 'song-loan'],
  ['song loan', 'song-loan'],
  ['triangle', 'triangle'],
  ['keng', 'triangle'],
  ['keng!', 'triangle'],
  ['trai-en-gô', 'triangle'],
  ['tambourine', 'tambourine'],
  ['xèng', 'tambourine'],
  ['xèng!', 'tambourine'],
  ['tem-bơ-rin', 'tambourine'],
  ['maracas', 'maracas'],
  ['xắc', 'maracas'],
  ['xắc!', 'maracas'],
  ['ma-ra-cát', 'maracas'],
  ['vo-tay', 'vo-tay'],
  ['bốp', 'vo-tay'],
  ['bốp!', 'vo-tay'],
  ['vỗ tay', 'vo-tay'],
  ['giam-chan', 'giam-chan'],
  ['thịch', 'giam-chan'],
  ['thịch!', 'giam-chan'],
  ['giậm chân', 'giam-chan'],
])

/** Resolve the per-hit percussion instrument encoded in `hit.syllable`, falling back to `fallback`. */
export function resolvePercHitId(syllable: string | undefined, fallback: PercId): PercId {
  if (!syllable) return fallback
  const trimmed = syllable.trim()
  if (isPercId(trimmed)) return trimmed
  return PERC_TAG_LOOKUP.get(trimmed.toLowerCase()) ?? fallback
}

const DRAFT_REFUSAL_TEXT: Record<ScoreRefusal, string> = {
  full: 'Ô nhịp đầy rồi',
  'not-allowed': 'Không hỗ trợ kiểu này',
  range: 'Ngoài tầm ghi nốt (Đô 3 – Đô 6)',
  limit: 'Bản nháp đã đủ 32 ô nhịp',
  overflow: 'Không vừa ô nhịp — hãy xoá bớt nốt trước khi đổi nhịp',
  'not-empty': 'Xoá nốt trước đã',
  invalid: '',
  'not-found': '',
}

const noopKv: DraftKV = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
}

const browserKv: DraftKV =
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
    ? {
        getItem: (k) => window.localStorage.getItem(k),
        setItem: (k, v) => window.localStorage.setItem(k, v),
        removeItem: (k) => window.localStorage.removeItem(k),
      }
    : noopKv

let kv: DraftKV = browserKv
let saveDelayMs = 250
let saveTimer: ReturnType<typeof setTimeout> | undefined
let pendingSave = false
let lifecycleBound = false

let state: InstrumentDraftState = {
  score: createFreshDraftScore(),
  playMode: 'step',
  tool: { base: 4, dot: false, rest: false },
  eraseMode: false,
  activeSurface: 'piano',
  selection: null,
  canUndo: false,
  canRedo: false,
  rev: 0,
}

let past: Score[] = []
let future: Score[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

function set(patch: Partial<InstrumentDraftState>): void {
  state = { ...state, ...patch, canUndo: past.length > 0, canRedo: future.length > 0 }
  emit()
}

function validSelection(s: Score, sel: DraftSelection | null): DraftSelection | null {
  if (!sel) return null
  if (sel.kind === 'note') {
    return s.melody.bars[sel.bar]?.[sel.index] ? sel : null
  }
  const row = s.rhythm.find((r) => r.id === sel.row)
  return row?.bars[sel.bar]?.[sel.index] ? sel : null
}

function scheduleAutosave(): void {
  pendingSave = true
  if (saveTimer !== undefined) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    flushInstrumentDraftSave()
  }, saveDelayMs)
}

/** Immediately flush any pending debounced write to `INSTRUMENT_DRAFT_KEY`. */
export function flushInstrumentDraftSave(): boolean {
  if (saveTimer !== undefined) {
    clearTimeout(saveTimer)
    saveTimer = undefined
  }
  if (!pendingSave) return true
  pendingSave = false
  return writeInstrumentDraft(kv, state.score)
}

function bindLifecycleListeners(): void {
  if (lifecycleBound || typeof window === 'undefined') return
  lifecycleBound = true
  const onHide = () => {
    flushInstrumentDraftSave()
  }
  const onVis = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      flushInstrumentDraftSave()
    }
  }
  window.addEventListener('pagehide', onHide)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVis)
  }
}

export interface InitInstrumentDraftOptions {
  kv?: DraftKV
  delayMs?: number
  /** Reset undo/redo stacks and UI state when re-initializing (default true). */
  resetUi?: boolean
}

/**
 * Hydrate the instrument draft store from `INSTRUMENT_DRAFT_KEY` (`'vonhac:dan:nhap:v1'`).
 * Runs automatically once in browser environments; tests can call this with an injectable `kv`.
 */
export function initInstrumentDraft(opts: InitInstrumentDraftOptions = {}): void {
  if (saveTimer !== undefined) {
    clearTimeout(saveTimer)
    saveTimer = undefined
  }
  pendingSave = false
  if (opts.kv) kv = opts.kv
  if (opts.delayMs !== undefined) saveDelayMs = Math.max(0, opts.delayMs)
  const { score, recovered } = readInstrumentDraft(kv)
  past = []
  future = []
  if (opts.resetUi !== false) {
    state = {
      score,
      playMode: 'step',
      tool: { base: 4, dot: false, rest: false },
      eraseMode: false,
      activeSurface: score.melody.instrument,
      selection: null,
      canUndo: false,
      canRedo: false,
      rev: state.rev + 1,
    }
  } else {
    state = {
      ...state,
      score,
      selection: null,
      canUndo: false,
      canRedo: false,
      rev: state.rev + 1,
    }
  }
  emit()
  if (recovered) {
    writeInstrumentDraft(kv, score)
    showToast('Bản nháp đàn bị lỗi dữ liệu — đã tạo bản nháp mới.', 2600)
  }
  bindLifecycleListeners()
}

// Auto-hydrate once on boot in real browser environments (self-contained per A6).
if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
  initInstrumentDraft({ kv: browserKv })
}

// ---- selectors & hooks ----

export const getInstrumentDraft = (): InstrumentDraftState => state

export function subscribeInstrumentDraft(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useInstrumentDraft<T>(select: (s: InstrumentDraftState) => T): T {
  const snap = () => select(state)
  return useSyncExternalStore(subscribeInstrumentDraft, snap, snap)
}

/** Duration in sixteenths of the active draft tool. */
export const draftToolTicks = (t: DraftTool): number => (t.dot ? (t.base * 3) / 2 : t.base)

/** True if the draft score has any melody note, extra melody note, or rhythm hit. */
export function draftHasContent(score: Score = state.score): boolean {
  return lastUsedBar(score) >= 0
}

// ---- core state commits & history ----

export function commitDraft(next: Score, opts: DraftCommitOptions = {}): void {
  const safe = sanitizeDraftScore(next)
  if (safe === state.score) return
  if (opts.history !== false) {
    past.push(state.score)
    if (past.length > HISTORY) past.shift()
    future = []
  }
  const sel = opts.select !== undefined ? opts.select : state.selection
  set({
    score: safe,
    selection: validSelection(safe, sel),
    rev: state.rev + 1,
  })
  scheduleAutosave()
}

export function applyDraft(r: ScoreResult, opts: DraftCommitOptions = {}): boolean {
  if (!r.ok) {
    const text = DRAFT_REFUSAL_TEXT[r.reason]
    if (text) showToast(text, 2000)
    return false
  }
  commitDraft(r.score, opts)
  return true
}

export function undoDraft(): boolean {
  const prev = past.pop()
  if (!prev) return false
  future.push(state.score)
  set({
    score: prev,
    selection: validSelection(prev, state.selection),
    rev: state.rev + 1,
  })
  scheduleAutosave()
  return true
}

export function redoDraft(): boolean {
  const next = future.pop()
  if (!next) return false
  past.push(state.score)
  set({
    score: next,
    selection: validSelection(next, state.selection),
    rev: state.rev + 1,
  })
  scheduleAutosave()
  return true
}

// ---- UI & settings setters ----

export function setDraftPlayMode(playMode: DraftPlayMode): void {
  if (playMode === state.playMode) return
  set({ playMode })
}

export function setDraftTool(patch: Partial<DraftTool>): void {
  const nextTool = { ...state.tool, ...patch }
  // Dotted 16th (1.5) or dotted whole (24) are invalid; clear dot when incompatible base is selected.
  if (nextTool.dot && (nextTool.base === 1 || nextTool.base === 16)) {
    nextTool.dot = false
  }
  set({ tool: nextTool, eraseMode: false })
}

export function setDraftEraseMode(eraseMode: boolean): void {
  if (eraseMode === state.eraseMode) return
  set({ eraseMode })
}

export function setDraftSurface(surface: DraftSurface): void {
  if (surface !== 'percussion' && state.score.melody.instrument !== surface) {
    const nextScore = setMelodyInstrument(state.score, surface)
    set({ activeSurface: surface, score: nextScore, rev: state.rev + 1 })
    scheduleAutosave()
    return
  }
  if (surface === state.activeSurface) return
  set({ activeSurface: surface })
}

export function selectDraft(sel: DraftSelection | null): void {
  const v = validSelection(state.score, sel)
  set({ selection: v })
}

export function setDraftTimeSig(timeSig: ScoreTimeSig): boolean {
  return applyDraft(setTimeSig(state.score, timeSig))
}

export function setDraftKey(key: KeySig): void {
  commitDraft(setKey(state.score, key))
}

export function setDraftBpm(bpm: number): void {
  commitDraft(setBpm(state.score, bpm), { history: false })
}

// ---- step-write, direct staff edit, live quantize, delete & clear ----

function lastNoteRefInScore(s: Score): DraftSelection | null {
  for (let b = s.melody.bars.length - 1; b >= 0; b--) {
    const bar = s.melody.bars[b]
    if (bar && bar.length > 0) {
      return { kind: 'note', bar: b, index: bar.length - 1 }
    }
  }
  return null
}

function lastHitRefInRow(s: Score, rowId: string): DraftSelection | null {
  const row = s.rhythm.find((r) => r.id === rowId)
  if (!row) return null
  for (let b = row.bars.length - 1; b >= 0; b--) {
    const bar = row.bars[b]
    if (bar && bar.length > 0) {
      return { kind: 'hit', row: rowId, bar: b, index: bar.length - 1 }
    }
  }
  return null
}

/**
 * Step-insert a played MIDI pitch (`48..84`) onto the draft's primary melody staff using
 * `spellMidi(midi, score.key)` + `stepInsertNote`.
 */
export function stepWriteMidi(midi: number): boolean {
  const spelled = spellMidi(midi, state.score.key)
  if (!spelled) {
    showToast(DRAFT_REFUSAL_TEXT.range, 2000)
    return false
  }
  const d = draftToolTicks(state.tool)
  const res = stepInsertNote(state.score, 'melody', {
    p: spelled.p,
    ...(spelled.acc !== undefined ? { acc: spelled.acc } : {}),
    d,
  })
  if (!res.ok) {
    const text = DRAFT_REFUSAL_TEXT[res.reason]
    if (text) showToast(text, 2000)
    return false
  }
  commitDraft(res.score, { select: lastNoteRefInScore(res.score) })
  return true
}

/** Step-insert a rest of the active tool duration onto melody or active percussion row. */
export function stepWriteRest(): boolean {
  const d = draftToolTicks(state.tool)
  if (state.activeSurface === 'percussion') {
    let cur = state.score
    let rowId = cur.rhythm[0]?.id
    if (!rowId) {
      const added = addRhythmRow(cur, 'trong')
      if (!added.ok) return false
      cur = added.score
      rowId = cur.rhythm[0]?.id
    }
    if (!rowId) return false
    const res = stepInsertPercHit(cur, rowId, { d, rest: true })
    if (!res.ok) {
      const text = DRAFT_REFUSAL_TEXT[res.reason]
      if (text) showToast(text, 2000)
      return false
    }
    commitDraft(res.score, { select: lastHitRefInRow(res.score, rowId) })
    return true
  }
  const res = stepInsertNote(state.score, 'melody', { p: null, d })
  if (!res.ok) {
    const text = DRAFT_REFUSAL_TEXT[res.reason]
    if (text) showToast(text, 2000)
    return false
  }
  commitDraft(res.score, { select: lastNoteRefInScore(res.score) })
  return true
}

/**
 * Step-insert a percussion hit for any of the 8 classroom percussion instruments (`percId`)
 * sequentially onto the draft's primary rhythm track (`rhythm[0]`), tagging each beat with its
 * instrument via `PERC_HIT_TAGS[percId]` so all 8 instruments flow beat-by-beat across measures
 * and play back with their true per-hit timbre.
 */
export function stepWritePercHit(percId: PercId): boolean {
  let cur = state.score
  let row = cur.rhythm[0]
  if (!row) {
    const added = addRhythmRow(cur, percId)
    if (!added.ok) return false
    cur = added.score
    row = cur.rhythm[0]
  } else if (row.bars.every((b) => b.length === 0) && row.instrument !== percId) {
    const changed = setRowInstrument(cur, row.id, percId)
    if (changed.ok) {
      cur = changed.score
      row = cur.rhythm[0]
    }
  }
  if (!row) return false
  const d = draftToolTicks(state.tool)
  const res = stepInsertPercHit(cur, row.id, { d, syllable: PERC_HIT_TAGS[percId] })
  if (!res.ok) {
    const text = DRAFT_REFUSAL_TEXT[res.reason]
    if (text) showToast(text, 2000)
    return false
  }
  commitDraft(res.score, { select: lastHitRefInRow(res.score, row.id) })
  return true
}

/** Place a note or rest at an explicit bar/tick on the draft's melody staff (click or palette drop). */
export function placeDraftNoteAt(
  bar: number,
  tick: number,
  pitch: number | null,
  d = draftToolTicks(state.tool),
  acc?: AccidentalKind,
): boolean {
  const note =
    pitch === null ? { p: null, d } : { p: pitch, d, ...(acc !== undefined ? { acc } : {}) }
  const res = placeNoteOnTrack(state.score, 'melody', bar, tick, note)
  if (!res.ok) {
    const text = DRAFT_REFUSAL_TEXT[res.reason]
    if (text) showToast(text, 2000)
    return false
  }
  const barNotes = res.score.melody.bars[bar] ?? []
  const starts = startTicks(barNotes)
  const idx = starts.indexOf(tick)
  commitDraft(res.score, {
    select: idx >= 0 ? { kind: 'note', bar, index: idx } : null,
  })
  return true
}

/** Place a rhythm hit or rest at an explicit row/bar/tick on the draft's rhythm staff. */
export function placeDraftHitAt(
  rowId: string,
  bar: number,
  tick: number,
  d = draftToolTicks(state.tool),
  rest = state.tool.rest,
  percId?: PercId,
): boolean {
  const rowBefore = state.score.rhythm.find((r) => r.id === rowId)
  const effectivePerc = percId ?? rowBefore?.instrument
  const hit: RhythmHit = rest
    ? { d, rest: true }
    : effectivePerc
      ? { d, syllable: PERC_HIT_TAGS[effectivePerc] }
      : { d }
  const res = setRhythmHit(state.score, rowId, bar, tick, hit)
  if (!res.ok) {
    const text = DRAFT_REFUSAL_TEXT[res.reason]
    if (text) showToast(text, 2000)
    return false
  }
  const row = res.score.rhythm.find((r) => r.id === rowId)
  const hits = row?.bars[bar] ?? []
  const starts = startTicks(hits)
  const idx = starts.indexOf(tick)
  commitDraft(res.score, {
    select: idx >= 0 ? { kind: 'hit', row: rowId, bar, index: idx } : null,
  })
  return true
}

export function deleteDraftNoteAt(bar: number, index: number): boolean {
  return applyDraft(deleteScoreNote(state.score, bar, index), { select: null })
}

export function deleteDraftHitAt(rowId: string, bar: number, tick: number): boolean {
  return applyDraft(clearRhythmHit(state.score, rowId, bar, tick), { select: null })
}

/**
 * Delete the currently selected note/hit, or if nothing is selected, delete the last note
 * (on melodic surfaces) or last hit (on percussion surface).
 */
export function deleteDraftTarget(): boolean {
  const sel = state.selection
  if (sel?.kind === 'note') {
    return deleteDraftNoteAt(sel.bar, sel.index)
  }
  if (sel?.kind === 'hit') {
    const row = state.score.rhythm.find((r) => r.id === sel.row)
    const barHits = row?.bars[sel.bar] ?? []
    const starts = startTicks(barHits)
    const tick = starts[sel.index]
    if (tick !== undefined) {
      return deleteDraftHitAt(sel.row, sel.bar, tick)
    }
  }
  if (state.activeSurface === 'percussion') {
    for (let rIdx = state.score.rhythm.length - 1; rIdx >= 0; rIdx--) {
      const row = state.score.rhythm[rIdx]
      if (!row) continue
      for (let b = row.bars.length - 1; b >= 0; b--) {
        const hits = row.bars[b] ?? []
        if (hits.length > 0) {
          const starts = startTicks(hits)
          const lastTick = starts[hits.length - 1]
          if (lastTick !== undefined) {
            return deleteDraftHitAt(row.id, b, lastTick)
          }
        }
      }
    }
    return false
  }
  const lastNote = lastNoteRefInScore(state.score)
  if (lastNote && lastNote.kind === 'note') {
    return deleteDraftNoteAt(lastNote.bar, lastNote.index)
  }
  return false
}

function padNoteBars(bars: readonly ScoreNote[][], len: number): ScoreNote[][] {
  const out = bars.map((b) => b.map((n) => ({ ...n })))
  while (out.length < len) out.push([])
  return out
}

function padHitBars(bars: readonly RhythmHit[][], len: number): RhythmHit[][] {
  const out = bars.map((b) => b.map((h) => ({ ...h })))
  while (out.length < len) out.push([])
  return out
}

/**
 * Commit a live-recorded sequence of melodic note events into the draft in 1 Undo step via
 * Ring-0 `quantizeLiveNotes`.
 */
export function applyLiveMelodyRecording(
  events: readonly LiveNoteEvent[],
  originMs: number,
  gridTicks = 2,
): boolean {
  if (events.length === 0) return false
  const quantized = quantizeLiveNotes(events, {
    bpm: state.score.bpm,
    timeSig: state.score.timeSig,
    key: state.score.key,
    gridTicks,
    maxBars: MAX_SCORE_BARS,
    originMs,
  })
  if (quantized.every((b) => b.length === 0)) return false
  const targetLen = Math.min(MAX_SCORE_BARS, Math.max(4, barCount(state.score), quantized.length))
  const next: Score = normalize({
    ...state.score,
    melody: {
      ...state.score.melody,
      bars: padNoteBars(quantized, targetLen),
    },
    extraMelodies: state.score.extraMelodies.map((m) => ({
      ...m,
      bars: padNoteBars(m.bars, targetLen),
    })),
    rhythm: state.score.rhythm.map((r) => ({
      ...r,
      bars: padHitBars(r.bars, targetLen),
    })),
  })
  commitDraft(next, { select: lastNoteRefInScore(next) })
  return true
}

const DESC_DURATIONS: readonly number[] = [...SCORE_DURATIONS].sort((a, b) => b - a)

function decomposeDuration(ticks: number): number[] {
  const out: number[] = []
  let rem = ticks
  while (rem > 0) {
    const pick = DESC_DURATIONS.find((d) => d <= rem) ?? 1
    out.push(pick)
    rem -= pick
  }
  return out
}

function quantizePercLayer(
  events: readonly { start: number; percId: PercId }[],
  cap: number,
  grid: number,
  maxBars: number,
): RhythmHit[][] {
  if (events.length === 0) return [[]]
  const maxTicks = maxBars * cap
  const hits = events.map((ev, idx) => {
    const barEnd = (Math.floor(ev.start / cap) + 1) * cap
    const nextStart = idx + 1 < events.length ? (events[idx + 1]?.start ?? maxTicks) : maxTicks
    const dur = Math.min(grid, barEnd - ev.start, nextStart - ev.start)
    return { start: ev.start, end: ev.start + Math.max(1, dur), percId: ev.percId }
  })
  const lastEnd = hits[hits.length - 1]?.end ?? 0
  const numBars = Math.min(maxBars, Math.max(1, Math.ceil(lastEnd / cap)))
  const bars: RhythmHit[][] = Array.from({ length: numBars }, () => [])

  const pushRestSpan = (fromTick: number, toTick: number) => {
    let t = fromTick
    while (t < toTick) {
      const b = Math.floor(t / cap)
      const barEnd = Math.min(toTick, (b + 1) * cap)
      let local = t
      while (local < barEnd) {
        const beatBoundary = (Math.floor(local / 4) + 1) * 4
        const segEnd = local % 4 === 0 ? barEnd : Math.min(barEnd, beatBoundary)
        for (const d of decomposeDuration(segEnd - local)) {
          ;(bars[b] as RhythmHit[]).push({ d, rest: true })
        }
        local = segEnd
      }
      t = barEnd
    }
  }

  let cursor = 0
  for (const h of hits) {
    if (h.start > cursor) pushRestSpan(cursor, h.start)
    const b = Math.floor(h.start / cap)
    const parts = decomposeDuration(h.end - h.start)
    parts.forEach((d, idx) => {
      ;(bars[b] as RhythmHit[]).push(
        idx === 0 ? { d, syllable: PERC_HIT_TAGS[h.percId] } : { d, rest: true },
      )
    })
    cursor = h.end
  }
  return bars
}

/**
 * Commit live-recorded percussion hits (supporting ALL 8 classroom percussion instruments)
 * sequentially onto the primary rhythm row (plus extra rows up to `MAX_RHYTHM_ROWS` only for
 * true simultaneous multi-touch strikes on the exact same quantized beat) in 1 Undo step.
 */
export function applyLivePercRecording(
  eventsByPerc: ReadonlyMap<PercId, readonly LivePercEvent[]>,
  originMs: number,
  gridTicks = 2,
): boolean {
  const bpm = state.score.bpm
  if (!Number.isFinite(bpm) || bpm <= 0) return false
  const grid = Math.max(1, Math.round(gridTicks))
  const cap = barCapacity(state.score.timeSig)
  const maxTicks = MAX_SCORE_BARS * cap
  const tickMs = (60 / bpm / 4) * 1000

  const flat: { start: number; onMs: number; percId: PercId }[] = []
  for (const [percId, list] of eventsByPerc.entries()) {
    for (const ev of list) {
      if (!Number.isFinite(ev.onMs)) continue
      const start = Math.max(0, Math.round((ev.onMs - originMs) / tickMs / grid) * grid)
      if (start < maxTicks) {
        flat.push({ start, onMs: ev.onMs, percId })
      }
    }
  }
  if (flat.length === 0) return false

  flat.sort((a, b) => a.start - b.start || a.onMs - b.onMs)

  // Group simultaneous strikes at the same quantized tick (deduping identical percId at same tick)
  const byTick = new Map<number, PercId[]>()
  for (const item of flat) {
    const arr = byTick.get(item.start) ?? []
    if (!arr.includes(item.percId)) {
      arr.push(item.percId)
      byTick.set(item.start, arr)
    }
  }

  const layers: { start: number; percId: PercId }[][] = []
  for (const [start, percs] of byTick.entries()) {
    const capped = percs.slice(0, MAX_RHYTHM_ROWS)
    capped.forEach((percId, layerIdx) => {
      let layer = layers[layerIdx]
      if (!layer) {
        layer = []
        layers[layerIdx] = layer
      }
      layer.push({ start, percId })
    })
  }

  const quantizedRows: { instrument: PercId; bars: RhythmHit[][] }[] = []
  let maxBarsNeeded = Math.max(4, barCount(state.score))
  for (const layer of layers) {
    if (layer.length === 0) continue
    const qBars = quantizePercLayer(layer, cap, grid, MAX_SCORE_BARS)
    if (qBars.some((b) => b.length > 0)) {
      quantizedRows.push({
        instrument: layer[0]?.percId ?? 'trong',
        bars: qBars,
      })
      maxBarsNeeded = Math.max(maxBarsNeeded, qBars.length)
    }
  }
  if (quantizedRows.length === 0) return false

  const targetLen = Math.min(MAX_SCORE_BARS, maxBarsNeeded)
  const nextRows: RhythmRow[] = quantizedRows.map((qr, idx) => ({
    id: `r${idx + 1}`,
    instrument: qr.instrument,
    bars: padHitBars(qr.bars, targetLen),
  }))
  const nextRowVols: Record<string, number> = { ...state.score.volumes.rows }
  for (const r of nextRows) {
    if (nextRowVols[r.id] === undefined) nextRowVols[r.id] = DEFAULT_VOLUME
  }

  const next: Score = normalize({
    ...state.score,
    melody: {
      ...state.score.melody,
      bars: padNoteBars(state.score.melody.bars, targetLen),
    },
    extraMelodies: state.score.extraMelodies.map((m) => ({
      ...m,
      bars: padNoteBars(m.bars, targetLen),
    })),
    rhythm: nextRows,
    volumes: { ...state.score.volumes, rows: nextRowVols },
  })
  commitDraft(next, { select: null })
  return true
}

/** Clear all draft notes/hits back to a fresh 4-bar draft (undoable with Ctrl+Z). */
export function clearDraft(): void {
  const inst: MelodyInstrument =
    state.activeSurface === 'percussion' ? state.score.melody.instrument : state.activeSurface
  const fresh = createFreshDraftScore({
    timeSig: state.score.timeSig,
    key: state.score.key,
    bpm: state.score.bpm,
    instrument: inst,
  })
  commitDraft(fresh, { select: null })
}
