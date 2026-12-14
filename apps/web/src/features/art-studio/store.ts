import {
  type BookBackdropId,
  type BookBrushKind,
  type BookShapeKind,
  type DecorStickerKind,
  isBookBrushKind,
  isBookShapeKind,
  isDecorColor,
  isDecorStickerKind,
  MAX_DECOR_STROKE_WIDTH,
  MIN_DECOR_STROKE_WIDTH,
  type Score,
} from '@vonhac/contracts'
import { changedSurface } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { getEditor, subscribeEditor } from '@/entities/score'

export type ArtTabId = 'brush' | 'shape' | 'sticker' | 'backdrop'
export type ArtMode = 'brush' | 'shape' | 'sticker' | 'eraser' | 'select'
export type ArtSelection = { kind: 'sticker'; id: string } | { kind: 'shape'; id: string } | null

export interface ArtFlipAnim {
  dir: 'next' | 'prev'
  seq: number
}

export interface ArtStudioState {
  activePage: 'music' | string
  spreadMode: boolean
  spreadArtPageId: string | null
  openArtTab: ArtTabId | null
  mode: ArtMode
  brush: BookBrushKind
  color: string
  fillColor: string | null
  width: number
  shapeKind: BookShapeKind
  stickerKind: DecorStickerKind
  selection: ArtSelection
  flipAnim: ArtFlipAnim | null
}

export const ART_BRUSH_CATALOG: readonly { id: BookBrushKind; label: string; desc: string }[] = [
  { id: 'pen', label: 'Bút mực', desc: 'Nét vẽ sắc nét rõ ràng' },
  { id: 'crayon', label: 'Sáp màu', desc: 'Nét sáp ấm áp tự nhiên' },
  { id: 'watercolor', label: 'Màu nước', desc: 'Màu loang nhẹ dịu mắt' },
  { id: 'magic', label: 'Bút phép thuật', desc: 'Nét vẽ lấp lánh ánh sao' },
]

export const ART_SHAPE_CATALOG: readonly { id: BookShapeKind; label: string }[] = [
  { id: 'line', label: 'Đường thẳng' },
  { id: 'circle', label: 'Hình tròn' },
  { id: 'rect', label: 'Hình chữ nhật' },
  { id: 'star', label: 'Ngôi sao' },
  { id: 'heart', label: 'Trái tim' },
  { id: 'cloud', label: 'Đám mây' },
]

export const ART_STICKER_CATALOG: readonly { kind: DecorStickerKind; label: string }[] = [
  { kind: 'note', label: 'Nốt nhạc' },
  { kind: 'flower', label: 'Hoa cúc' },
  { kind: 'sun', label: 'Mặt trời' },
  { kind: 'star', label: 'Ngôi sao' },
  { kind: 'bird', label: 'Chim nhỏ' },
  { kind: 'butterfly', label: 'Bươm bướm' },
  { kind: 'cloud', label: 'Đám mây' },
  { kind: 'rainbow', label: 'Cầu vồng' },
  { kind: 'drum', label: 'Chuông nhạc' },
  { kind: 'piano', label: 'Đũa phép' },
  { kind: 'heart', label: 'Trái tim' },
  { kind: 'leaf', label: 'Hoa đỏ' },
  { kind: 'hand-do', label: 'Kí hiệu Đô' },
  { kind: 'hand-re', label: 'Kí hiệu Rê' },
  { kind: 'hand-mi', label: 'Kí hiệu Mi' },
  { kind: 'hand-pha', label: 'Kí hiệu Pha' },
  { kind: 'hand-son', label: 'Kí hiệu Son' },
  { kind: 'hand-la', label: 'Kí hiệu La' },
  { kind: 'hand-si', label: 'Kí hiệu Si' },
]

export const ART_BACKDROP_CATALOG: readonly {
  id: BookBackdropId
  label: string
  desc: string
}[] = [
  { id: 'cream', label: 'Giấy kem', desc: 'Trang giấy sáng êm mắt' },
  { id: 'floral-frame', label: 'Khung hoa', desc: 'Viền hoa màu nước dịu dàng' },
  { id: 'meadow', label: 'Đồng cỏ', desc: 'Khung cảnh đồng cỏ nắng mai' },
  { id: 'festival', label: 'Lễ hội', desc: 'Sân khấu lễ hội rực rỡ' },
  { id: 'dotted', label: 'Giấy chấm', desc: 'Lưới chấm bi dễ căn hình' },
]

export const ART_COLOR_SWATCHES: readonly { color: string; label: string }[] = [
  { color: '#231914', label: 'Mực đen' },
  { color: '#e53935', label: 'Đỏ rực' },
  { color: '#f97316', label: 'Cam tươi' },
  { color: '#eab308', label: 'Vàng nắng' },
  { color: '#22c55e', label: 'Xanh lá' },
  { color: '#06b6d4', label: 'Xanh ngọc' },
  { color: '#2563eb', label: 'Xanh dương' },
  { color: '#6366f1', label: 'Chàm' },
  { color: '#9333ea', label: 'Tím hoa' },
  { color: '#ec4899', label: 'Hồng phấn' },
  { color: '#8d5524', label: 'Nâu gỗ' },
  { color: '#ffffff', label: 'Trắng tinh' },
]

export const ART_FILL_SWATCHES: readonly { color: string | null; label: string }[] = [
  { color: null, label: 'Không tô' },
  { color: '#fef3c7', label: 'Vàng kem' },
  { color: '#fce7f3', label: 'Hồng nhạt' },
  { color: '#dbeafe', label: 'Xanh trời' },
  { color: '#dcfce7', label: 'Xanh cốm' },
  { color: '#f3e8ff', label: 'Tím lavender' },
  { color: '#ffedd5', label: 'Cam đào' },
]

const INITIAL_STATE: ArtStudioState = {
  activePage: 'music',
  spreadMode: false,
  spreadArtPageId: null,
  openArtTab: 'brush',
  mode: 'brush',
  brush: 'magic',
  color: '#e53935',
  fillColor: '#fef3c7',
  width: 10,
  shapeKind: 'star',
  stickerKind: 'star',
  selection: null,
  flipAnim: null,
}

let state: ArtStudioState = { ...INITIAL_STATE }
let flipSeq = 0
let idCounter = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function nextArtItemId(prefix: 'st' | 'sh' | 'sk'): string {
  idCounter += 1
  return `${prefix}-${idCounter}`
}

export function getArtStudio(): ArtStudioState {
  return state
}

export function subscribeArtStudio(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useArtStudio(): ArtStudioState
export function useArtStudio<T>(selector: (s: ArtStudioState) => T): T
export function useArtStudio<T = ArtStudioState>(selector?: (s: ArtStudioState) => T): T {
  const snap = () => (selector ? selector(state) : (state as unknown as T))
  return useSyncExternalStore(subscribeArtStudio, snap, snap)
}

export function setArtState(patch: Partial<ArtStudioState>): void {
  const next: ArtStudioState = { ...state }
  if (patch.activePage !== undefined) next.activePage = patch.activePage
  if (patch.spreadMode !== undefined) next.spreadMode = patch.spreadMode
  if (patch.spreadArtPageId !== undefined) next.spreadArtPageId = patch.spreadArtPageId
  if (patch.openArtTab !== undefined) next.openArtTab = patch.openArtTab
  if (patch.mode !== undefined) next.mode = patch.mode
  if (patch.brush !== undefined && isBookBrushKind(patch.brush)) next.brush = patch.brush
  if (patch.color !== undefined && isDecorColor(patch.color)) next.color = patch.color
  if (patch.fillColor !== undefined) {
    next.fillColor =
      patch.fillColor === null
        ? null
        : isDecorColor(patch.fillColor)
          ? patch.fillColor
          : next.fillColor
  }
  if (patch.width !== undefined && Number.isFinite(patch.width)) {
    next.width = Math.max(
      MIN_DECOR_STROKE_WIDTH,
      Math.min(MAX_DECOR_STROKE_WIDTH, Math.round(patch.width)),
    )
  }
  if (patch.shapeKind !== undefined && isBookShapeKind(patch.shapeKind)) {
    next.shapeKind = patch.shapeKind
  }
  if (patch.stickerKind !== undefined && isDecorStickerKind(patch.stickerKind)) {
    next.stickerKind = patch.stickerKind
  }
  if (patch.selection !== undefined) next.selection = patch.selection
  if (patch.flipAnim !== undefined) next.flipAnim = patch.flipAnim

  if (
    next.activePage === state.activePage &&
    next.spreadMode === state.spreadMode &&
    next.spreadArtPageId === state.spreadArtPageId &&
    next.openArtTab === state.openArtTab &&
    next.mode === state.mode &&
    next.brush === state.brush &&
    next.color === state.color &&
    next.fillColor === state.fillColor &&
    next.width === state.width &&
    next.shapeKind === state.shapeKind &&
    next.stickerKind === state.stickerKind &&
    next.selection === state.selection &&
    next.flipAnim === state.flipAnim
  ) {
    return
  }
  state = next
  emit()
}

export function setOpenArtTab(tab: ArtTabId | null): void {
  setArtState({ openArtTab: tab })
}

export function setArtSelection(selection: ArtSelection): void {
  setArtState({ selection })
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function setActiveBookPage(
  page: 'music' | string,
  opts: { animate?: boolean; dir?: 'next' | 'prev' } = {},
): void {
  const prevPage = state.activePage
  const changed = prevPage !== page
  let nextFlip = state.flipAnim
  if (changed && opts.animate !== false && !prefersReducedMotion()) {
    flipSeq += 1
    nextFlip = { dir: opts.dir ?? (page === 'music' ? 'prev' : 'next'), seq: flipSeq }
  }
  setArtState({
    activePage: page,
    spreadMode: false,
    spreadArtPageId: page !== 'music' ? page : state.spreadArtPageId,
    selection: changed ? null : state.selection,
    flipAnim: nextFlip,
  })
}

export function clearFlipAnim(seq?: number): void {
  if (!state.flipAnim) return
  if (seq !== undefined && state.flipAnim.seq !== seq) return
  setArtState({ flipAnim: null })
}

export function setSpreadMode(on: boolean, artPageId?: string): void {
  const pages = getEditor().score.bookPages
  if (on && pages.length === 0) return
  const resolvedArtId =
    artPageId ??
    (state.activePage !== 'music' && pages.some((p) => p.id === state.activePage)
      ? state.activePage
      : state.spreadArtPageId && pages.some((p) => p.id === state.spreadArtPageId)
        ? state.spreadArtPageId
        : (pages[0]?.id ?? null))
  setArtState({
    spreadMode: on,
    spreadArtPageId: resolvedArtId,
    selection: null,
  })
}

export function resetArtStudio(): void {
  state = { ...INITIAL_STATE }
  emit()
}

// ---- M7 "Undo Reveals" tracker (scoped strictly to undo/redo transitions, never normal commits) ----

export interface EditorHistorySnapshot {
  id: string
  score: Score
  canUndo: boolean
  canRedo: boolean
}

export type HistoryRevealEvent =
  | { kind: 'song-changed' }
  | { kind: 'undo-reveal'; surface: 'music' | string }
  | { kind: 'none' }

/**
 * Pure reference-identity tracker that distinguishes `undo()` / `redo()` from normal `commit()`
 * without modifying `entities/score`. `commit()` always produces a fresh `Score` object reference,
 * whereas `undo()` / `redo()` always restore a previously seen `Score` reference.
 */
export class UndoRevealTracker {
  private seen = new WeakSet<Score>()
  private prevId: string
  private prevScore: Score
  private prevCanRedo: boolean

  constructor(initial: EditorHistorySnapshot) {
    this.prevId = initial.id
    this.prevScore = initial.score
    this.prevCanRedo = initial.canRedo
    this.seen.add(initial.score)
  }

  observe(next: EditorHistorySnapshot): HistoryRevealEvent {
    if (next.id !== this.prevId) {
      this.seen = new WeakSet<Score>([next.score])
      this.prevId = next.id
      this.prevScore = next.score
      this.prevCanRedo = next.canRedo
      return { kind: 'song-changed' }
    }
    if (next.score === this.prevScore) {
      this.prevCanRedo = next.canRedo
      return { kind: 'none' }
    }
    const isUndoOrRedo =
      this.seen.has(next.score) && (next.canRedo || (this.prevCanRedo && next.canUndo))
    const oldScore = this.prevScore
    this.seen.add(next.score)
    this.prevScore = next.score
    this.prevCanRedo = next.canRedo

    if (isUndoOrRedo) {
      const surface = changedSurface(oldScore, next.score)
      if (surface !== null) return { kind: 'undo-reveal', surface }
    }
    return { kind: 'none' }
  }
}

let historySyncUnsub: (() => void) | null = null
let historyTracker: UndoRevealTracker | null = null

/**
 * Start observing `entities/score` once per app lifetime so:
 * 1. Loading another song resets `CreativeBook` to `'music'` (`spreadMode: false`).
 * 2. Undo/redo reveals whichever surface changed (`M7`) without firing on normal commits/bridges.
 */
export function ensureArtHistorySync(): void {
  if (historySyncUnsub) return
  historyTracker = new UndoRevealTracker(getEditor())
  historySyncUnsub = subscribeEditor(() => {
    if (!historyTracker) return
    const ed = getEditor()
    const ev = historyTracker.observe(ed)
    if (ev.kind === 'song-changed') {
      setArtState({
        activePage: 'music',
        spreadMode: false,
        spreadArtPageId: ed.score.bookPages[0]?.id ?? null,
        selection: null,
        flipAnim: null,
      })
      return
    }
    if (ev.kind === 'undo-reveal') {
      if (!state.spreadMode && ev.surface !== state.activePage) {
        const dir = ev.surface === 'music' ? 'prev' : 'next'
        setActiveBookPage(ev.surface, { animate: !prefersReducedMotion(), dir })
      } else {
        setArtSelection(null)
      }
      return
    }
    // Safety guard: if the currently shown art page no longer exists, fall back cleanly.
    if (
      state.activePage !== 'music' &&
      !ed.score.bookPages.some((p) => p.id === state.activePage)
    ) {
      setArtState({
        activePage: ed.score.bookPages[0]?.id ?? 'music',
        spreadMode: false,
        selection: null,
      })
    } else if (state.spreadMode && ed.score.bookPages.length === 0) {
      setArtState({ spreadMode: false, spreadArtPageId: null, selection: null })
    }
  })
}
