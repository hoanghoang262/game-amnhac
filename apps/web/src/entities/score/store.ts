import type { Score } from '@vonhac/contracts'
import {
  isRhythmOnly,
  melodyTrackBars,
  newScoreFromPreset,
  type ScoreRefusal,
  type ScoreResult,
} from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { showToast } from '@/shared/lib/toast'

/**
 * The open score and everything about editing it: undo/redo history, the selection, the value
 * picked in the toolbox (the "tool"), the active melody track and the live mix (mutes). One small
 * external store; React reads it with `useEditor(selector)`, everything else with `getEditor()` /
 * `subscribeEditor`.
 */

export type Selection =
  | { kind: 'note'; bar: number; index: number; trackId?: string }
  | { kind: 'hit'; row: string; bar: number; index: number }

/** Canvas pointer interaction mode: write notes, select/edit without stray notes, or hand-pan scroll. */
export type PointerMode = 'write' | 'select' | 'hand'

/** The value picked in the toolbox: a base duration (sixteenths), dotted or not, note or rest. */
export interface Tool {
  base: number
  dot: boolean
  rest: boolean
}

/** Reactive assembly state for the blank-sheet jigsaw workflow (view-only, not stored in Score v4). */
export interface SheetAssembly {
  hasStaff: boolean
  hasClef: boolean
  hasTimeSig: boolean
  hasEndBar: boolean
}

export const FULL_ASSEMBLY: SheetAssembly = {
  hasStaff: true,
  hasClef: true,
  hasTimeSig: true,
  hasEndBar: true,
}

export const BLANK_ASSEMBLY: SheetAssembly = {
  hasStaff: false,
  hasClef: false,
  hasTimeSig: false,
  hasEndBar: false,
}

/** True if the score has any notes, hits, extra melodic tracks, or rhythm rows. */
export function scoreHasContent(s: Score): boolean {
  if (s.extraMelodies.length > 0 || s.rhythm.length > 0) return true
  if (s.melody.bars.some((b) => b.length > 0)) return true
  if (s.extraMelodies.some((m) => m.bars.some((b) => b.length > 0))) return true
  if (s.rhythm.some((r) => r.bars.some((b) => b.length > 0))) return true
  return false
}

/** True when staff, clef, and time signature are all assembled and ready for notes. */
export function isAssemblyReady(a: SheetAssembly): boolean {
  return a.hasStaff && a.hasClef && a.hasTimeSig
}

export interface EditorState {
  score: Score
  /** Library id of the open score. */
  id: string
  selection: Selection | null
  tool: Tool
  /** Active melodic track id receiving staff taps, Piano REC, and Motif inserts ('melody' or extra id). */
  activeMelodyId: string
  /** Quick-erase mode for tapping notes/hits to delete them. */
  eraseMode: boolean
  /** Canvas pointer mode ('write' | 'select' | 'hand'). */
  pointerMode: PointerMode
  /** Focus view ("Tập trung") showing only `activeMelodyId` + rhythm rows while playback plays full band. */
  focusMode: boolean
  /** Track id -> muted (session only, never saved). */
  muted: Readonly<Record<string, boolean>>
  canUndo: boolean
  canRedo: boolean
  /** Bumps on every change of `score` (autosave watches it). */
  rev: number
  /**
   * View only: a rhythm-only score hides its empty staff. Decided once when a score is loaded;
   * edits never change it; `showStaff` clears it until the score is loaded again.
   */
  hideStaff: boolean
  /** Blank-sheet jigsaw assembly state (existing songs open full; brand-new empty sheets start blank). */
  assembly: SheetAssembly
}

const HISTORY = 100

let state: EditorState = {
  score: newScoreFromPreset('lop1', {
    bars: 4,
    rhythmRows: 0,
    showLyrics: false,
    showNoteNames: true,
    decorTheme: 'meadow',
  }),
  id: '',
  selection: null,
  tool: { base: 4, dot: false, rest: false },
  activeMelodyId: 'melody',
  eraseMode: false,
  pointerMode: 'select',
  focusMode: false,
  muted: {},
  canUndo: false,
  canRedo: false,
  rev: 0,
  hideStaff: false,
  assembly: BLANK_ASSEMBLY,
}
let past: Score[] = []
let future: Score[] = []
const listeners = new Set<() => void>()

function set(patch: Partial<EditorState>): void {
  state = { ...state, ...patch, canUndo: past.length > 0, canRedo: future.length > 0 }
  for (const l of listeners) l()
}

export const getEditor = (): EditorState => state

export function subscribeEditor(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** React hook: a slice of the editor state (return state fields or primitives, not new objects). */
export function useEditor<T>(select: (s: EditorState) => T): T {
  return useSyncExternalStore(subscribeEditor, () => select(state))
}

/** Duration in sixteenths of a tool. */
export const toolTicks = (t: Tool): number => (t.dot ? (t.base * 3) / 2 : t.base)

function validActiveMelody(s: Score, id: string): string {
  if (id === 'melody') return 'melody'
  return s.extraMelodies.some((m) => m.id === id) ? id : 'melody'
}

/** Keep a selection only if it still points at something. */
function validSelection(s: Score, sel: Selection | null): Selection | null {
  if (!sel) return null
  if (sel.kind === 'note') {
    const bars = melodyTrackBars(s, sel.trackId ?? 'melody')
    return bars?.[sel.bar]?.[sel.index] ? sel : null
  }
  const row = s.rhythm.find((r) => r.id === sel.row)
  return row?.bars[sel.bar]?.[sel.index] ? sel : null
}

// ---- fx events (pop on place, wiggle on refusal); the score view animates them ----

export type EditorFx =
  | { kind: 'placed'; bar: number; index: number; row?: string; trackId?: string }
  | { kind: 'refused'; bar: number | null; reason: ScoreRefusal }
const fxListeners = new Set<(fx: EditorFx) => void>()
export function onEditorFx(l: (fx: EditorFx) => void): () => void {
  fxListeners.add(l)
  return () => fxListeners.delete(l)
}
export function emitFx(fx: EditorFx): void {
  for (const l of fxListeners) l(fx)
}

/** A few words for a refusal (shown in a toast next to the wiggle). Empty = motion only. */
export const REFUSAL_TEXT: Record<ScoreRefusal, string> = {
  full: 'Ô nhịp đầy rồi',
  'not-allowed': 'Không hỗ trợ kiểu này',
  range: 'Ngoài tầm cao',
  limit: 'Đủ rồi',
  overflow: 'Không vừa ô nhịp',
  'not-empty': 'Xoá nốt trước đã',
  invalid: '',
  'not-found': '',
}

// ---- actions ----

export interface CommitOptions {
  /** Record in undo history (default true). Settings sliders pass false. */
  history?: boolean
  /** Selection after the change (default: kept if still valid). */
  select?: Selection | null
  /** Optional new active melody track id. */
  activeMelodyId?: string
}

/** Replace the score with a new version. */
export function commit(next: Score, opts: CommitOptions = {}): void {
  if (next === state.score) return
  if (opts.history !== false) {
    past.push(state.score)
    if (past.length > HISTORY) past.shift()
    future = []
  }
  const sel = opts.select !== undefined ? opts.select : state.selection
  const activeMelodyId = validActiveMelody(next, opts.activeMelodyId ?? state.activeMelodyId)
  const focusMode = next.extraMelodies.length > 0 ? state.focusMode : false
  set({
    score: next,
    selection: validSelection(next, sel),
    activeMelodyId,
    focusMode,
    rev: state.rev + 1,
  })
}

/**
 * Apply the result of a core edit. A refusal changes nothing and emits a `refused` fx (the score
 * view wiggles the bar, a toast says why); returns whether it was applied.
 */
export function apply(r: ScoreResult, opts: CommitOptions & { bar?: number } = {}): boolean {
  if (!r.ok) {
    emitFx({ kind: 'refused', bar: opts.bar ?? null, reason: r.reason })
    const text = REFUSAL_TEXT[r.reason]
    if (text) showToast(text, 1800)
    return false
  }
  commit(r.score, opts)
  return true
}

export function undo(): void {
  const prev = past.pop()
  if (!prev) return
  future.push(state.score)
  set({
    score: prev,
    selection: validSelection(prev, state.selection),
    activeMelodyId: validActiveMelody(prev, state.activeMelodyId),
    focusMode: prev.extraMelodies.length > 0 ? state.focusMode : false,
    rev: state.rev + 1,
  })
}

export function redo(): void {
  const next = future.pop()
  if (!next) return
  past.push(state.score)
  set({
    score: next,
    selection: validSelection(next, state.selection),
    activeMelodyId: validActiveMelody(next, state.activeMelodyId),
    focusMode: next.extraMelodies.length > 0 ? state.focusMode : false,
    rev: state.rev + 1,
  })
}

/** Open another score: history and selection start fresh. */
export function loadScore(score: Score, id: string): void {
  past = []
  future = []
  set({
    score,
    id,
    selection: null,
    activeMelodyId: 'melody',
    eraseMode: false,
    pointerMode: 'select',
    focusMode: false,
    muted: {},
    rev: state.rev + 1,
    hideStaff: isRhythmOnly(score),
    assembly: scoreHasContent(score) ? FULL_ASSEMBLY : BLANK_ASSEMBLY,
  })
}

/** Toggle one blank-sheet assembly piece (setting clef/timesig/endbar automatically enables staff). */
export function setAssemblyPiece(piece: keyof SheetAssembly, value = true): void {
  const cur = state.assembly
  const next: SheetAssembly = {
    ...cur,
    [piece]: value,
    ...(value && piece !== 'hasStaff' ? { hasStaff: true } : {}),
  }
  if (
    next.hasStaff === cur.hasStaff &&
    next.hasClef === cur.hasClef &&
    next.hasTimeSig === cur.hasTimeSig &&
    next.hasEndBar === cur.hasEndBar
  ) {
    return
  }
  set({ assembly: next })
}

/** Assemble all sheet pieces immediately. */
export function assembleAll(): void {
  const cur = state.assembly
  if (cur.hasStaff && cur.hasClef && cur.hasTimeSig && cur.hasEndBar) return
  set({ assembly: FULL_ASSEMBLY })
}

/** Clear all sheet pieces back to a blank white page. */
export function resetAssembly(): void {
  const cur = state.assembly
  if (!cur.hasStaff && !cur.hasClef && !cur.hasTimeSig && !cur.hasEndBar) return
  set({ assembly: BLANK_ASSEMBLY })
}

/** Bring the staff back for the open score (until it is loaded again). */
export function showStaff(): void {
  set({ hideStaff: false })
}

export function setActiveMelody(id: string): void {
  const next = validActiveMelody(state.score, id)
  if (next === state.activeMelodyId) return
  set({ activeMelodyId: next })
}

export function setEraseMode(eraseMode: boolean): void {
  if (eraseMode === state.eraseMode && (!eraseMode || state.pointerMode === 'write')) return
  set(eraseMode ? { eraseMode: true, pointerMode: 'write' } : { eraseMode: false })
}

export function setPointerMode(pointerMode: PointerMode): void {
  if (pointerMode === state.pointerMode && (pointerMode === 'write' || !state.eraseMode)) return
  set(pointerMode === 'write' ? { pointerMode } : { pointerMode, eraseMode: false })
}

export function setFocusMode(focusMode: boolean): void {
  const next = state.score.extraMelodies.length > 0 ? focusMode : false
  if (next === state.focusMode) return
  set({ focusMode: next })
}

export function select(sel: Selection | null): void {
  const v = validSelection(state.score, sel)
  const cur = state.selection
  if (v === cur) return
  if (
    v &&
    cur &&
    v.kind === cur.kind &&
    v.bar === cur.bar &&
    v.index === cur.index &&
    ((v.kind === 'note' &&
      cur.kind === 'note' &&
      (v.trackId ?? 'melody') === (cur.trackId ?? 'melody')) ||
      (v.kind === 'hit' && cur.kind === 'hit' && v.row === cur.row))
  ) {
    return
  }
  const activeMelodyId =
    v?.kind === 'note'
      ? validActiveMelody(state.score, v.trackId ?? 'melody')
      : state.activeMelodyId
  set({ selection: v, activeMelodyId })
}

export function setTool(patch: Partial<Tool>): void {
  set({ tool: { ...state.tool, ...patch }, eraseMode: false, pointerMode: 'write' })
}

export function setMuted(track: string, muted: boolean): void {
  set({ muted: { ...state.muted, [track]: muted } })
}

export function setMutedMap(muted: Readonly<Record<string, boolean>>): void {
  set({ muted })
}
