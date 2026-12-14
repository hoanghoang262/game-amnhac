import type { Score, ScoreLibraryIndex, ScorePreset } from '@vonhac/contracts'
import { emptyScoreLibrary } from '@vonhac/contracts'
import { newScoreFromPreset, setTitle } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { showToast } from '@/shared/lib/toast'
import {
  importNotebookLibrary,
  type KV,
  newScoreId,
  readIndex,
  readRaw,
  readScore,
  removeScore,
  touchItem,
  writeIndex,
  writeScore,
} from './persistence'
import { getEditor, loadScore, resetAssembly, subscribeEditor } from './store'

/**
 * The library session: the index (reactive), opening / adding / removing scores and the autosave
 * of the open one. Storage and clock are injectable for tests.
 */

export interface LibraryEnv {
  kv: KV
  now: () => number
  seed: () => number
}

const browserKv: KV = {
  getItem: (k) => window.localStorage.getItem(k),
  setItem: (k, v) => window.localStorage.setItem(k, v),
  removeItem: (k) => window.localStorage.removeItem(k),
}

/** The open score changed since it was last written. */
let dirty = false
let env: LibraryEnv = { kv: browserKv, now: () => Date.now(), seed: () => Math.random() * 1e9 }
let index: ScoreLibraryIndex = emptyScoreLibrary()
const listeners = new Set<() => void>()

function setIndex(next: ScoreLibraryIndex): void {
  index = next
  writeIndex(env.kv, next)
  for (const l of listeners) l()
}

export const getLibrary = (): ScoreLibraryIndex => index

export function useLibrary(): ScoreLibraryIndex {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => index,
  )
}

function blankSheetScore(preset: ScorePreset = 'lop1', title?: string): Score {
  return {
    ...newScoreFromPreset(preset, {
      ...(title !== undefined ? { title } : {}),
      bars: 4,
      rhythmRows: 0,
      showLyrics: false,
      showNoteNames: true,
      decorTheme: 'meadow',
    }),
    hideMelodyBadge: true,
  }
}

/**
 * Start of a session: read the index, import the old notebook library once, open the last score
 * (or the newest readable one, or a fresh 4-bar blank Lớp 1 score).
 */
export function initLibrary(e: Partial<LibraryEnv> = {}): void {
  env = { ...env, ...e }
  let idx = importNotebookLibrary(env.kv, readIndex(env.kv))
  const order = [
    ...(idx.currentId ? [idx.currentId] : []),
    ...[...idx.items].sort((a, b) => b.updatedAt - a.updatedAt).map((i) => i.id),
  ]
  for (const id of order) {
    const r = readScore(env.kv, id)
    if (r?.ok) {
      index = { ...idx, currentId: id }
      writeIndex(env.kv, index)
      loadScore(r.score, id)
      return
    }
  }
  const score = blankSheetScore('lop1')
  const id = newScoreId(idx, env.now(), env.seed())
  writeScore(env.kv, id, score)
  idx = { ...touchItem(idx, id, score, env.now()), currentId: id }
  index = idx
  writeIndex(env.kv, idx)
  loadScore(score, id)
}

/** Save the open score right away (autosave does this after every change). */
export function saveNow(): boolean {
  const { score, id } = getEditor()
  if (!id) return false
  const ok = writeScore(env.kv, id, score)
  if (ok) {
    dirty = false
    setIndex({ ...touchItem(index, id, score, env.now()), currentId: id })
  }
  return ok
}

/**
 * Add a score to the library and open it. Returns its id. When storage is full the score still
 * opens (it can be exported) but is not listed until a later save succeeds.
 */
export function addAndOpen(score: Score): string {
  if (dirty) saveNow()
  const id = newScoreId(index, env.now(), env.seed())
  if (writeScore(env.kv, id, score)) {
    setIndex({ ...touchItem(index, id, score, env.now()), currentId: id })
  } else {
    warnStorageFull()
  }
  loadScore(score, id)
  dirty = !index.items.some((i) => i.id === id)
  return id
}

export function newFromPreset(preset: ScorePreset): string {
  return addAndOpen(blankSheetScore(preset))
}

/** Create and open a fresh 4-bar blank white page with BLANK_ASSEMBLY ready for drag-and-drop. */
export function newBlankScore(title?: string): string {
  const id = addAndOpen(blankSheetScore('lop1', title))
  resetAssembly()
  return id
}

/** Open a stored score. Returns the parse error, or null on success. */
export function openStored(id: string): string | null {
  if (id === getEditor().id) return null
  const r = readScore(env.kv, id)
  if (!r) return 'Không tìm thấy bài.'
  if (!r.ok) return r.error
  if (dirty) saveNow()
  setIndex({ ...index, currentId: id })
  loadScore(r.score, id)
  return null
}

/** The score of an id (the open one is read from the editor, the others from storage). */
export function peekScore(id: string): Score | null {
  if (id === getEditor().id) return getEditor().score
  const r = readScore(env.kv, id)
  return r?.ok ? r.score : null
}

/** Remove a score. Removing the open one opens the newest other one (or a fresh score). */
export function removeStored(id: string): void {
  removeScore(env.kv, id)
  const items = index.items.filter((i) => i.id !== id)
  const wasOpen = id === getEditor().id
  setIndex({ ...index, items, currentId: wasOpen ? null : index.currentId })
  if (!wasOpen) return
  const next = [...items].sort((a, b) => b.updatedAt - a.updatedAt)
  for (const it of next) {
    const r = readScore(env.kv, it.id)
    if (r?.ok) {
      setIndex({ ...index, currentId: it.id })
      loadScore(r.score, it.id)
      return
    }
  }
  newFromPreset(getEditor().score.preset)
}

const WARN_EVERY_MS = 10_000
let lastWarn = Number.NEGATIVE_INFINITY

/** Tell the teacher a save failed (at most once every 10 s, but again on every later failure). */
export function warnStorageFull(): void {
  const t = env.now()
  if (t - lastWarn < WARN_EVERY_MS) return
  lastWarn = t
  showToast('Bộ nhớ đầy: hãy xuất tệp để giữ bài.')
}

/** Save the open score shortly after every change, and when the page is hidden. */
export function startAutosave(delayMs = 350): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastRev = getEditor().rev
  let lastId = getEditor().id
  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    if (!saveNow()) warnStorageFull()
  }
  const unsub = subscribeEditor(() => {
    const s = getEditor()
    if (s.rev === lastRev) return
    const sameScore = s.id === lastId
    lastRev = s.rev
    lastId = s.id
    if (!sameScore) return // opening a score is not a change of it
    dirty = true
    clearTimeout(timer)
    timer = setTimeout(flush, delayMs)
  })
  const onHide = () => {
    if (timer !== undefined) flush()
  }
  const onVis = () => {
    if (document.visibilityState === 'hidden') onHide()
  }
  window.addEventListener('pagehide', onHide)
  document.addEventListener('visibilitychange', onVis)
  return () => {
    onHide()
    unsub()
    window.removeEventListener('pagehide', onHide)
    document.removeEventListener('visibilitychange', onVis)
  }
}

/** Rename any stored score (open or closed) and persist immediately. */
export function renameStoredScore(id: string, nextTitle: string): boolean {
  const clean = nextTitle.trim()
  if (!clean) return false
  const ed = getEditor()
  if (id === ed.id) {
    const updated = setTitle(ed.score, clean)
    loadScore(updated, id)
    const ok = writeScore(env.kv, id, updated)
    if (ok) {
      dirty = false
      setIndex({ ...touchItem(index, id, updated, env.now()), currentId: id })
    }
    return ok
  }
  const r = readScore(env.kv, id)
  if (!r?.ok) return false
  const updated = setTitle(r.score, clean)
  const ok = writeScore(env.kv, id, updated)
  if (ok) {
    setIndex(touchItem(index, id, updated, env.now()))
  }
  return ok
}

/** Raw stored text of a score (export of an unreadable one). */
export function rawStored(id: string): string | null {
  return readRaw(env.kv, id)
}
