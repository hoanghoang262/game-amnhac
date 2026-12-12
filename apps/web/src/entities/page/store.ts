import type { LevelId, Note, NotebookPage, TimeSig } from '@vonhac/core'
import {
  addRow,
  appendNote,
  capacity,
  clearPiece,
  copyMeasureNotes,
  deleteNote,
  dropCheck,
  duplicateMeasure,
  findNote,
  insertNote,
  moveBeadSlot,
  moveNote,
  type PieceKind,
  type PieceResult,
  pasteMeasureNotes,
  placeClef,
  placeEnd,
  placeSig,
  type RefuseReason,
  relocateNote,
  removePieceOf,
  setBeadSlot,
  setPitch,
  slotOfNote,
  stepNatural,
  transposePiece,
} from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { getPrefs, setPrefs } from '@/shared/settings/prefs'
import {
  type AppState,
  applyResult,
  canPlace,
  commitPiece,
  initialState,
  type LabelMode,
  loadPage,
  newPage,
  redo,
  setBpm,
  switchLevel,
  undo,
} from './appState'

/** Outcome of an editing action. Refusals carry a reason the UI can turn into a gentle message. */
export type ActionResult = { ok: true } | { ok: false; reason: RefuseReason }

let clipboard: Note[] | null = null
let state: AppState = initialState()
const listeners = new Set<() => void>()

function set(next: AppState): void {
  if (next === state) return
  const prev = state
  state = next
  // Measure selection and the copied measure belong to one page: drop them when the page or level
  // changes, or when the selected measures no longer exist.
  const sel = getPrefs().toMeasure ?? getPrefs().fromMeasure
  if (prev.pageId !== next.pageId || prev.level !== next.level) {
    clipboard = null
    if (sel !== null) setPrefs({ fromMeasure: null, toMeasure: null })
  } else if (sel !== null && sel >= next.piece.measures.length) {
    setPrefs({ fromMeasure: null, toMeasure: null })
  }
  for (const l of listeners) l()
}

function edit(
  fn: (s: AppState) => PieceResult,
  selectId?: (s: AppState, r: PieceResult) => string | null | undefined,
): ActionResult {
  const result = fn(state)
  if (!result.ok) return result
  set(applyResult(state, result, selectId?.(state, result)))
  return { ok: true }
}

/** Refuse pitches that cannot be written at the current level (black keys, out of range). */
function guard(midi: number | null, run: () => ActionResult): ActionResult {
  return canPlace(state, midi) ? run() : { ok: false, reason: 'invalid' }
}

/** The page must have the pieces a note needs (row, clef, time signature) in that measure. */
function needs(measure: number): ActionResult | null {
  const why = dropCheck(state.piece, measure, state.level)
  return why ? { ok: false, reason: why } : null
}

/** The one place that holds notebook state. Components read via `useApp` and call `actions`. */
export const hasClipboard = (): boolean => clipboard !== null

export const actions = {
  getState: (): AppState => state,

  /** Start a blank page of another level (see persistence.switchLevel, which also keeps the old page). */
  setLevel: (level: LevelId) => set(switchLevel(state, level)),
  setTitle: (title: string) => set({ ...state, title }),
  /** Replace the page on screen. Pass the saved page's id so later saves update the same entry. */
  loadPage: (page: NotebookPage, pageId?: string) => set(loadPage(state, page, pageId)),
  newPage: () => set(newPage(state)),

  /** Insert a note/rest into a measure at an insertion index. Refused when the measure is full. */
  insertNote: (measure: number, index: number, note: Note): ActionResult =>
    needs(measure) ??
    guard(note.midi, () =>
      edit(
        (s) => insertNote(s.piece, measure, index, note),
        () => note.id,
      ),
    ),
  moveNote: (id: string, measure: number, index: number): ActionResult =>
    edit((s) => moveNote(s.piece, id, measure, index)),
  /** Move a note and change its pitch in one undoable step. */
  relocateNote: (id: string, measure: number, index: number, midi: number | null): ActionResult =>
    needs(measure) ??
    guard(midi, () => edit((s) => relocateNote(s.piece, id, measure, index, midi))),
  /** Lớp 1: move a bead between slots. */
  moveBead: (from: number, to: number): ActionResult =>
    needs(Math.floor(to / (capacity(state.piece) / 2))) ??
    edit((s) => moveBeadSlot(s.piece, from, to)),
  /** Remove a note; on Lớp 1 the slot becomes empty so the other bead keeps its beat. */
  removeNote: (id: string): ActionResult => {
    if (state.level === 1) {
      const slot = slotOfNote(state.piece, id)
      if (slot === null) return { ok: false, reason: 'not-found' }
      const r = edit(
        (s) => setBeadSlot(s.piece, slot, null),
        () => null,
      )
      return r
    }
    return edit(
      (s) => deleteNote(s.piece, id),
      () => null,
    )
  },
  setPitch: (id: string, midi: number): ActionResult =>
    guard(midi, () => edit((s) => setPitch(s.piece, id, midi))),
  deleteNote: (id: string): ActionResult =>
    edit(
      (s) => deleteNote(s.piece, id),
      () => null,
    ),
  /** "Ghi từ đàn": append after the last written note. */
  appendNote: (note: Note): ActionResult =>
    guard(note.midi, () =>
      edit((s) => appendNote(s.piece, note, (m) => dropCheck(s.piece, m, s.level))),
    ),
  /** Lớp 1: put a bead (or a rest with midi = null) in a slot of the bead row. */
  setBeadSlot: (slot: number, midi: number | null): ActionResult =>
    needs(Math.floor(slot / (capacity(state.piece) / 2))) ??
    guard(midi, () => edit((s) => setBeadSlot(s.piece, slot, midi))),
  /** Jigsaw pieces: a staff strip / bead string, a clef for a row, the time signature, the end bar. */
  placeRow: (): ActionResult => edit((s) => addRow(s.piece)),
  placeClef: (row: number): ActionResult => edit((s) => placeClef(s.piece, row)),
  placeSig: (sig: TimeSig): ActionResult => edit((s) => placeSig(s.piece, sig)),
  placeEnd: (): ActionResult => edit((s) => placeEnd(s.piece)),
  removePiece: (kind: PieceKind, row = 0): ActionResult =>
    edit(
      (s) => removePieceOf(s.piece, kind, row),
      () => null,
    ),
  selectPiece: (sel: { kind: PieceKind; row: number } | null) =>
    set({ ...state, selectedPiece: sel, selectedNoteId: null }),
  setTrayTab: (trayTab: AppState['trayTab']) => set({ ...state, trayTab }),
  copyMeasure: (m: number): void => {
    clipboard = copyMeasureNotes(state.piece, m)
  },
  pasteMeasure: (m: number): ActionResult => {
    if (!clipboard) return { ok: false, reason: 'invalid' }
    const clip = clipboard
    return edit((s) => pasteMeasureNotes(s.piece, m, clip, s.level))
  },
  duplicateMeasure: (m: number): ActionResult => edit((s) => duplicateMeasure(s.piece, m, s.level)),
  /** One white-key step up/down for a single note (refused at the range edges). */
  stepNote: (id: string, dir: 1 | -1): ActionResult => {
    const loc = findNote(state.piece, id)
    if (!loc || loc.note.midi === null) return { ok: false, reason: 'not-found' }
    return actions.setPitch(id, stepNatural(loc.note.midi, dir))
  },
  transpose: (steps: number): ActionResult => edit((s) => transposePiece(s.piece, steps, s.level)),
  clear: () => set(commitPiece(state, clearPiece(state.piece), null)),

  undo: () => set(undo(state)),
  redo: () => set(redo(state)),
  select: (id: string | null) => set({ ...state, selectedNoteId: id, selectedPiece: null }),

  setBpm: (bpm: number) => set(setBpm(state, bpm)),
  setLoop: (loop: boolean) => set({ ...state, loop }),
  setMetronome: (metronome: boolean) => set({ ...state, metronome }),
  setRecording: (recording: boolean) => set({ ...state, recording }),
  setLabelMode: (labelMode: LabelMode) => set({ ...state, labelMode }),
  setColoredKeys: (coloredKeys: boolean) => set({ ...state, coloredKeys }),
  setColorNotes: (colorNotes: boolean) => set({ ...state, colorNotes }),
  /** Pick (or with null / the same index again, drop) the palette item used by tap-to-place. */
  setPalette: (index: number | null) =>
    set({
      ...state,
      paletteIndex: index === state.paletteIndex ? null : index,
      selectedNoteId: index === null || index === state.paletteIndex ? state.selectedNoteId : null,
    }),
}

/** Subscribe outside React (playback sync, autosave). Returns the unsubscribe function. */
export function subscribeStore(l: () => void): () => void {
  return subscribe(l)
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Subscribe to a slice of state. The selector must return a stable reference for unchanged data. */
export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state))
}
