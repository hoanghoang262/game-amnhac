import type { Score } from '@vonhac/contracts'
import { isRhythmOnly, newScoreFromPreset, type ScoreRefusal, type ScoreResult } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { showToast } from '@/shared/lib/toast'

/**
 * The open score and everything about editing it: undo/redo history, the selection, the value
 * picked in the dock (the "tool") and the live mix (mutes). One small external store; React
 * reads it with `useEditor(selector)`, everything else with `getEditor()` / `subscribeEditor`.
 */

export type Selection =
  | { kind: 'note'; bar: number; index: number }
  | { kind: 'hit'; row: string; bar: number; index: number }

/** The value picked in the dock: a base duration (sixteenths), dotted or not, note or rest. */
export interface Tool {
  base: number
  dot: boolean
  rest: boolean
}

export interface EditorState {
  score: Score
  /** Library id of the open score. */
  id: string
  selection: Selection | null
  tool: Tool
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
}

const HISTORY = 100

let state: EditorState = {
  score: newScoreFromPreset('lop1'),
  id: '',
  selection: null,
  tool: { base: 4, dot: false, rest: false },
  muted: {},
  canUndo: false,
  canRedo: false,
  rev: 0,
  hideStaff: false,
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

/** Keep a selection only if it still points at something. */
function validSelection(s: Score, sel: Selection | null): Selection | null {
  if (!sel) return null
  if (sel.kind === 'note') return s.melody.bars[sel.bar]?.[sel.index] ? sel : null
  const row = s.rhythm.find((r) => r.id === sel.row)
  return row?.bars[sel.bar]?.[sel.index] ? sel : null
}

// ---- fx events (pop on place, wiggle on refusal); the score view animates them ----

export type EditorFx =
  | { kind: 'placed'; bar: number; index: number; row?: string }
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
  'not-allowed': 'Lớp này chưa dùng',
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
  set({ score: next, selection: validSelection(next, sel), rev: state.rev + 1 })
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
  set({ score: prev, selection: validSelection(prev, state.selection), rev: state.rev + 1 })
}

export function redo(): void {
  const next = future.pop()
  if (!next) return
  past.push(state.score)
  set({ score: next, selection: validSelection(next, state.selection), rev: state.rev + 1 })
}

/** Open another score: history and selection start fresh. */
export function loadScore(score: Score, id: string): void {
  past = []
  future = []
  set({
    score,
    id,
    selection: null,
    muted: {},
    rev: state.rev + 1,
    hideStaff: isRhythmOnly(score),
  })
}

/** Bring the staff back for the open score (until it is loaded again). */
export function showStaff(): void {
  set({ hideStaff: false })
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
    (v.kind === 'note' || (cur.kind === 'hit' && v.row === cur.row))
  ) {
    return
  }
  set({ selection: v })
}

export function setTool(patch: Partial<Tool>): void {
  set({ tool: { ...state.tool, ...patch } })
}

export function setMuted(track: string, muted: boolean): void {
  set({ muted: { ...state.muted, [track]: muted } })
}
