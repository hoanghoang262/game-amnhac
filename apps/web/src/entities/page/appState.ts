import type { NotebookPage, PieceKind, TimeSig } from '@vonhac/core'
import {
  blankPiece,
  canWrite,
  clampBpm,
  DEFAULT_BPM,
  type LevelId,
  type Piece,
  type PieceResult,
} from '@vonhac/core'

export type LabelMode = 'solfege' | 'letter' | 'none'

/** A paper-state: everything about the notebook page currently on screen. Pure data, no React. */
export interface AppState {
  /** Id of the page on screen (key in the saved pages list). */
  pageId: string
  level: LevelId
  title: string
  piece: Piece
  past: Piece[]
  future: Piece[]
  selectedNoteId: string | null
  bpm: number
  loop: boolean
  metronome: boolean
  /** "Ghi từ đàn": piano notes are appended to the page. */
  recording: boolean
  labelMode: LabelMode
  coloredKeys: boolean
  /** Palette item picked for tap-to-place (index in the level palette), or null. */
  paletteIndex: number | null
  /** Colour the noteheads on the staff by pitch. */
  colorNotes: boolean
  /** A placed building piece selected for removal (clef of a row, time signature...). */
  selectedPiece: { kind: PieceKind; row: number } | null
  /** Tab of the pencil-case tray. `draw` is reserved for the drawing pen (next node). */
  trayTab: 'build' | 'notes' | 'draw'
  /** What the page is doing: arranging music, or (next node) drawing behind/over the staff. */
  pageMode: 'music' | 'draw'
}

const HISTORY_LIMIT = 100

/** A level's new page is truly blank: the child builds the staff, clef and time signature. */
export function freshPiece(_level: LevelId, timeSig?: TimeSig): Piece {
  return blankPiece(timeSig ?? '2/4')
}

let pageCounter = 0

/** Unique id for a notebook page. */
export function newPageId(): string {
  pageCounter += 1
  return `p${Date.now().toString(36)}${pageCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/** Whether a pitch may be written on the current level's page (rests, null, always may). */
export function canPlace(state: AppState, midi: number | null): boolean {
  return midi === null || canWrite(state.level, midi)
}

export const DEFAULT_TITLE = 'Trang không tên'

export function initialState(level: LevelId = 1): AppState {
  return {
    pageId: newPageId(),
    level,
    title: DEFAULT_TITLE,
    piece: freshPiece(level),
    past: [],
    future: [],
    selectedNoteId: null,
    bpm: DEFAULT_BPM,
    loop: false,
    metronome: false,
    recording: false,
    labelMode: 'solfege',
    coloredKeys: true,
    paletteIndex: null,
    colorNotes: true,
    selectedPiece: null,
    trayTab: 'build',
    pageMode: 'music',
  }
}

/** Replace the current piece, recording undo history. */
export function commitPiece(
  state: AppState,
  piece: Piece,
  selectedNoteId?: string | null,
): AppState {
  if (piece === state.piece) return state
  return {
    ...state,
    piece,
    past: [...state.past, state.piece].slice(-HISTORY_LIMIT),
    future: [],
    selectedNoteId: selectedNoteId === undefined ? state.selectedNoteId : selectedNoteId,
    selectedPiece: null,
  }
}

/** Apply a piece operation result; refused operations leave the state untouched. */
export function applyResult(
  state: AppState,
  result: PieceResult,
  selectId?: string | null,
): AppState {
  return result.ok ? commitPiece(state, result.piece, selectId) : state
}

export function undo(state: AppState): AppState {
  const prev = state.past[state.past.length - 1]
  if (!prev) return state
  return {
    ...state,
    piece: prev,
    past: state.past.slice(0, -1),
    future: [state.piece, ...state.future],
    selectedNoteId: null,
  }
}

export function redo(state: AppState): AppState {
  const next = state.future[0]
  if (!next) return state
  return {
    ...state,
    piece: next,
    past: [...state.past, state.piece],
    future: state.future.slice(1),
    selectedNoteId: null,
  }
}

/**
 * A page belongs to one level. Switching level starts a blank page of that level (new id, default
 * title); the caller saves the old page first and may open a saved page of the target level instead.
 */
export function switchLevel(state: AppState, level: LevelId): AppState {
  if (level === state.level) return state
  return newPage({ ...state, level })
}

/** Load a stored/imported page: replaces the current level's piece. A new id is made unless given. */
export function loadPage(
  state: AppState,
  page: NotebookPage,
  pageId: string = newPageId(),
): AppState {
  return {
    ...state,
    pageId,
    level: page.level,
    title: page.title,
    bpm: page.bpm,
    piece: page.piece,
    past: [],
    future: [],
    selectedNoteId: null,
    paletteIndex: null,
  }
}

/** Start a blank page at the current level with a new id and the default title. */
export function newPage(state: AppState): AppState {
  return loadPage(state, {
    title: DEFAULT_TITLE,
    level: state.level,
    bpm: state.bpm,
    piece: freshPiece(state.level),
  })
}

export function setBpm(state: AppState, bpm: number): AppState {
  return { ...state, bpm: clampBpm(bpm) }
}

export function toPage(state: AppState): NotebookPage {
  return { title: state.title, level: state.level, bpm: state.bpm, piece: state.piece }
}
