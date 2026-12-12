import type { LevelId } from './primitives'

/** The saved-pages library kept in localStorage. */
export const STORAGE_KEY = 'vo-nhac-sang-tao:v1'
export const LIBRARY_VERSION = 1

export interface SavedEntry {
  id: string
  title: string
  level: LevelId
  /** Milliseconds since the epoch. */
  updatedAt: number
  /** The page in the versioned export format (see `page.ts`). */
  data: unknown
  /** The data could not be read as a page. It is kept untouched so it can be exported, never dropped. */
  broken?: boolean
}

export interface Library {
  version: number
  /** Page that was open last (restored on start). */
  currentId: string | null
  pages: SavedEntry[]
}
