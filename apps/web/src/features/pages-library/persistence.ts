import type { LevelId, NotebookPage } from '@vonhac/core'
import { isEmpty } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { type AppState, actions, DEFAULT_TITLE, subscribeStore, toPage } from '@/entities/page'
import { showToast } from '@/shared/lib/toast'
import { emptyLibrary, type Library, loadLibrary, saveLibrary } from '@/shared/storage/library'
import {
  entryToPage,
  latestOfLevel,
  removePage,
  renamePage,
  setCurrent,
  upsertPage,
} from './library'

const DEBOUNCE_MS = 500
const COPY_SUFFIX = ' (bản của em)'

function kv() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

let library: Library = emptyLibrary()
const listeners = new Set<() => void>()
let warnedFull = false

function setLibrary(next: Library) {
  library = next
  for (const l of listeners) l()
}

function persist() {
  const store = kv()
  if (!store) return
  if (!saveLibrary(store, library) && !warnedFull) {
    warnedFull = true
    showToast(
      'Không lưu được vào máy này (bộ nhớ trình duyệt đầy hoặc bị chặn). Hãy xuất tệp .json để giữ bài.',
      6000,
    )
  }
}

export function useLibrary(): Library {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => library,
  )
}

/** What was last saved or loaded, so autosave only writes real user changes. */
let clean: { pageId: string; piece: unknown; title: string; bpm: number } | null = null

/** Remember the current page as already saved (after opening an example or restoring). */
export function markClean(): void {
  const s = actions.getState()
  clean = { pageId: s.pageId, piece: s.piece, title: s.title, bpm: s.bpm }
}

function isClean(s: AppState): boolean {
  return (
    !!clean &&
    clean.pageId === s.pageId &&
    clean.piece === s.piece &&
    clean.title === s.title &&
    clean.bpm === s.bpm
  )
}

function pristine(s: AppState): boolean {
  return (
    isEmpty(s.piece) && s.title === DEFAULT_TITLE && !library.pages.some((p) => p.id === s.pageId)
  )
}

/** Write the open page into the library now (if it has real changes). */
export function saveNow(): void {
  const s = actions.getState()
  if (isClean(s) || pristine(s)) return
  setLibrary(upsertPage(library, s.pageId, toPage(s), Date.now()))
  markClean()
  persist()
}

/** Load the library and reopen the page that was open last. Call before the first render. */
export function restoreLastPage(): void {
  const store = kv()
  if (!store) return
  setLibrary(loadLibrary(store))
  const entry = library.pages.find((p) => p.id === library.currentId)
  const page = entry ? entryToPage(entry) : null
  if (entry && page) {
    actions.loadPage(page, entry.id)
    markClean()
  }
}

/** Autosave (debounced) on every change, and flush when the tab is hidden or closed. */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const unsub = subscribeStore(() => {
    clearTimeout(timer)
    timer = setTimeout(saveNow, DEBOUNCE_MS)
  })
  const flush = () => saveNow()
  const onVis = () => {
    if (document.visibilityState === 'hidden') saveNow()
  }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', onVis)
  return () => {
    clearTimeout(timer)
    unsub()
    window.removeEventListener('pagehide', flush)
    document.removeEventListener('visibilitychange', onVis)
  }
}

/** Open a saved page (saves the current one first). */
export function openSaved(id: string): boolean {
  saveNow()
  const entry = library.pages.find((p) => p.id === id)
  const page = entry ? entryToPage(entry) : null
  if (!entry || !page) return false
  actions.loadPage(page, entry.id)
  markClean()
  setLibrary(setCurrent(library, entry.id))
  persist()
  return true
}

/** Open a page that is not stored (an example or an import). `save` decides if it counts as the user's own. */
export function openPage(page: NotebookPage, save: boolean): void {
  saveNow()
  // An opened example is the child's own copy from now on.
  actions.loadPage(save ? page : { ...page, title: `${page.title}${COPY_SUFFIX}` })
  if (save) saveNow()
  else markClean()
}

export function newBlankPage(): void {
  saveNow()
  actions.newPage()
  markClean()
}

export function renameSaved(id: string, title: string): void {
  const s = actions.getState()
  if (s.pageId === id) actions.setTitle(title.trim() || s.title)
  setLibrary(renamePage(library, id, title, Date.now()))
  persist()
}

export function deleteSaved(id: string): void {
  const wasOpen = actions.getState().pageId === id
  setLibrary(removePage(library, id))
  persist()
  if (wasOpen) {
    actions.newPage()
    markClean()
  }
}

/**
 * Switch level. A page belongs to one level: save the open page, then open the most recent saved
 * page of the target level, or a blank page with a new id.
 */
export function switchLevel(level: LevelId): void {
  if (actions.getState().level === level) return
  saveNow()
  const entry = latestOfLevel(library, level)
  const page = entry ? entryToPage(entry) : null
  if (entry && page) {
    actions.loadPage(page, entry.id)
    setLibrary(setCurrent(library, entry.id))
    persist()
  } else {
    actions.setLevel(level)
  }
  markClean()
}
