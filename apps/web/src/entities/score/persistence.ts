import {
  emptyScoreLibrary,
  isScoreId,
  parseScoreLibraryIndex,
  parseStoredScore,
  SCORE_KEY_PREFIX,
  SCORE_LIBRARY_KEY,
  type Score,
  type ScoreLibraryIndex,
  type ScoreLibraryItem,
  type ScoreParseResult,
  STORAGE_KEY,
  toStoredScore,
} from '@vonhac/contracts'

/**
 * Storage of the classroom library: one key per score (`SCORE_KEY_PREFIX + id`, a StoredScore)
 * plus a small index (`SCORE_LIBRARY_KEY`). Everything read goes through the contracts parsers;
 * nothing here throws. The old notebook library (`STORAGE_KEY`) is imported once and left as is.
 */

export interface KV {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const scoreKey = (id: string) => `${SCORE_KEY_PREFIX}${id}`

export function readIndex(kv: KV): ScoreLibraryIndex {
  try {
    const raw = kv.getItem(SCORE_LIBRARY_KEY)
    return raw ? parseScoreLibraryIndex(JSON.parse(raw)) : emptyScoreLibrary()
  } catch {
    return emptyScoreLibrary()
  }
}

export function writeIndex(kv: KV, idx: ScoreLibraryIndex): boolean {
  try {
    kv.setItem(SCORE_LIBRARY_KEY, JSON.stringify(idx))
    return true
  } catch {
    return false
  }
}

/** The stored score of an id: parsed (v1/v2 pages are migrated), or null when there is none. */
export function readScore(kv: KV, id: string): ScoreParseResult | null {
  let raw: string | null
  try {
    raw = kv.getItem(scoreKey(id))
  } catch {
    return null
  }
  if (raw === null) return null
  try {
    return parseStoredScore(JSON.parse(raw))
  } catch {
    return { ok: false, error: 'Tệp không đọc được.' }
  }
}

/** The raw text of a stored score (export of an unreadable one). */
export function readRaw(kv: KV, id: string): string | null {
  try {
    return kv.getItem(scoreKey(id))
  } catch {
    return null
  }
}

export function writeScore(kv: KV, id: string, score: Score): boolean {
  try {
    kv.setItem(scoreKey(id), JSON.stringify(toStoredScore(score)))
    return true
  } catch {
    return false
  }
}

export function removeScore(kv: KV, id: string): void {
  try {
    kv.removeItem(scoreKey(id))
  } catch {
    /* nothing to do */
  }
}

/** A fresh storage id that is not in the index. `seed` makes it deterministic in tests. */
export function newScoreId(idx: ScoreLibraryIndex, now: number, seed: number): string {
  let n = Math.abs(Math.floor(seed)) % 1_679_616
  for (;;) {
    const id = `b${now.toString(36)}-${n.toString(36)}`
    if (isScoreId(id) && !idx.items.some((i) => i.id === id)) return id
    n += 1
  }
}

/** Insert or refresh an item (title, preset, time) of the index. */
export function touchItem(
  idx: ScoreLibraryIndex,
  id: string,
  score: Score,
  now: number,
): ScoreLibraryIndex {
  const item: ScoreLibraryItem = { id, title: score.title, preset: score.preset, updatedAt: now }
  const items = idx.items.some((i) => i.id === id)
    ? idx.items.map((i) => (i.id === id ? item : i))
    : [...idx.items, item]
  return { ...idx, items }
}

/**
 * Import the old notebook library once: every readable page becomes a score (format v2 -> v3 by
 * `parseStoredScore`). Unreadable pages are skipped (the old key is never modified). The import is
 * marked in the index so it never runs twice.
 */
export function importNotebookLibrary(kv: KV, idx: ScoreLibraryIndex): ScoreLibraryIndex {
  if (idx.migrated) return idx
  let next: ScoreLibraryIndex = { ...idx, migrated: true }
  let raw: string | null = null
  try {
    raw = kv.getItem(STORAGE_KEY)
  } catch {
    return next
  }
  if (!raw) return next
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return next
  }
  const pages = (data as { pages?: unknown })?.pages
  const currentOld = (data as { currentId?: unknown })?.currentId
  if (!Array.isArray(pages)) return next
  pages.forEach((p, i) => {
    const entry = (p ?? {}) as { id?: unknown; updatedAt?: unknown; data?: unknown }
    const parsed = parseStoredScore(entry.data)
    if (!parsed.ok) return
    const updatedAt = typeof entry.updatedAt === 'number' ? entry.updatedAt : 0
    const id = newScoreId(next, updatedAt, i + 1)
    if (!writeScore(kv, id, parsed.score)) return
    next = touchItem(next, id, parsed.score, updatedAt)
    if (entry.id === currentOld) next.currentId = id
  })
  return next
}

/** Newest first (what the library panel shows). */
export function byNewest(items: readonly ScoreLibraryItem[]): ScoreLibraryItem[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => b.it.updatedAt - a.it.updatedAt || b.i - a.i)
    .map((x) => x.it)
}
