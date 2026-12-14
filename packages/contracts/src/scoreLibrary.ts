import { MAX_TITLE_LENGTH } from './page'
import { isScorePreset, type ScorePreset } from './score'

/**
 * The classroom tool's library (see docs/contracts/score.md, "Library"). Each score is stored
 * under its own key (`SCORE_KEY_PREFIX + id`, a `StoredScore`, read with `parseStoredScore`), so an
 * autosave writes one score and this small index, never the whole library.
 */
export const SCORE_LIBRARY_KEY = 'vonhac:thu-vien:v1'
export const SCORE_KEY_PREFIX = 'vonhac:bai:'
/** Isolated storage key for the instrument playground draft (strictly outside `SCORE_KEY_PREFIX`). */
export const INSTRUMENT_DRAFT_KEY = 'vonhac:dan:nhap:v1'
export const SCORE_LIBRARY_VERSION = 1
export const MAX_LIBRARY_ITEMS = 500

export interface ScoreLibraryItem {
  id: string
  title: string
  preset: ScorePreset
  /** Milliseconds since the epoch. */
  updatedAt: number
}

export interface ScoreLibraryIndex {
  version: 1
  /** Score that was open last (restored on start). */
  currentId: string | null
  /** Newest first is a UI choice; stored order is insertion order. */
  items: ScoreLibraryItem[]
  /** The old notebook library (`STORAGE_KEY`) was already imported once. */
  migrated?: true
}

export const emptyScoreLibrary = (): ScoreLibraryIndex => ({
  version: SCORE_LIBRARY_VERSION,
  currentId: null,
  items: [],
})

const ID_RX = /^[a-z0-9-]{1,40}$/

/** A storage id: lowercase letters, digits and dashes, 1..40 chars. */
export function isScoreId(v: unknown): v is string {
  return typeof v === 'string' && ID_RX.test(v)
}

/**
 * Read an index from unknown data. Never throws: malformed items are dropped (their score keys
 * stay in storage untouched), unknown versions give an empty index.
 */
export function parseScoreLibraryIndex(data: unknown): ScoreLibraryIndex {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return emptyScoreLibrary()
  const o = data as Record<string, unknown>
  if (o.version !== SCORE_LIBRARY_VERSION) return emptyScoreLibrary()
  const items: ScoreLibraryItem[] = []
  const seen = new Set<string>()
  if (Array.isArray(o.items)) {
    for (const raw of o.items as unknown[]) {
      if (items.length >= MAX_LIBRARY_ITEMS) break
      if (typeof raw !== 'object' || raw === null) continue
      const it = raw as Record<string, unknown>
      if (!isScoreId(it.id) || seen.has(it.id)) continue
      seen.add(it.id)
      items.push({
        id: it.id,
        title: typeof it.title === 'string' ? it.title.slice(0, MAX_TITLE_LENGTH) : '',
        preset: isScorePreset(it.preset) ? it.preset : 'lop1',
        updatedAt:
          typeof it.updatedAt === 'number' && Number.isFinite(it.updatedAt) ? it.updatedAt : 0,
      })
    }
  }
  const currentId = typeof o.currentId === 'string' && seen.has(o.currentId) ? o.currentId : null
  const out: ScoreLibraryIndex = { version: SCORE_LIBRARY_VERSION, currentId, items }
  if (o.migrated === true) out.migrated = true
  return out
}
