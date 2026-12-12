import type { LevelId, Library, SavedEntry } from '@vonhac/contracts'
import { type NotebookPage, parsePage, toStored } from '@vonhac/core'

/** Pure operations on the saved-pages library (reading/writing storage is `shared/storage`). */

export function upsertPage(lib: Library, id: string, page: NotebookPage, now: number): Library {
  const entry: SavedEntry = {
    id,
    title: page.title,
    level: page.level,
    updatedAt: now,
    data: toStored(page),
  }
  const exists = lib.pages.some((p) => p.id === id)
  return {
    ...lib,
    currentId: id,
    pages: exists ? lib.pages.map((p) => (p.id === id ? entry : p)) : [...lib.pages, entry],
  }
}

export function renamePage(lib: Library, id: string, title: string, now: number): Library {
  const clean = title.trim().slice(0, 80)
  if (!clean) return lib
  return {
    ...lib,
    pages: lib.pages.map((p) =>
      p.id === id
        ? { ...p, title: clean, updatedAt: now, data: { ...(p.data as object), title: clean } }
        : p,
    ),
  }
}

export function removePage(lib: Library, id: string): Library {
  return {
    ...lib,
    currentId: lib.currentId === id ? null : lib.currentId,
    pages: lib.pages.filter((p) => p.id !== id),
  }
}

export function setCurrent(lib: Library, id: string | null): Library {
  return lib.currentId === id ? lib : { ...lib, currentId: id }
}

export function entryToPage(entry: SavedEntry): NotebookPage | null {
  if (entry.broken) return null
  const r = parsePage(entry.data)
  return r.ok ? r.page : null
}

/** Pages sorted newest first. */
export function sortedPages(lib: Library): SavedEntry[] {
  return [...lib.pages].sort((a, b) => b.updatedAt - a.updatedAt)
}

/** The most recently saved page of a level, or null. */
export function latestOfLevel(lib: Library, level: LevelId): SavedEntry | null {
  return sortedPages(lib).find((p) => !p.broken && p.level === level) ?? null
}
