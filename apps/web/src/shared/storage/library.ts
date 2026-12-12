import { LIBRARY_VERSION, type Library, type SavedEntry, STORAGE_KEY } from '@vonhac/contracts'
import { parsePage } from '@vonhac/core'

export { LIBRARY_VERSION, type Library, type SavedEntry, STORAGE_KEY }

/** Minimal key/value storage (localStorage, or a fake in tests). */
export interface KV {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function emptyLibrary(): Library {
  return { version: LIBRARY_VERSION, currentId: null, pages: [] }
}

/** Read the library. Broken or foreign data is dropped; this never throws. */
export function loadLibrary(kv: KV): Library {
  let raw: string | null = null
  try {
    raw = kv.getItem(STORAGE_KEY)
  } catch {
    return emptyLibrary()
  }
  if (!raw) return emptyLibrary()
  /** Unreadable library: keep the raw text under a backup key before anything can overwrite it. */
  const rescue = (): Library => {
    try {
      kv.setItem(`${STORAGE_KEY}:backup`, raw as string)
    } catch {
      /* storage full: nothing more can be done */
    }
    return emptyLibrary()
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return rescue()
  }
  if (typeof data !== 'object' || data === null) return rescue()
  const obj = data as Record<string, unknown>
  if (typeof obj.version !== 'number' || obj.version > LIBRARY_VERSION) return rescue()
  const pages: SavedEntry[] = []
  if (Array.isArray(obj.pages)) {
    for (const [i, e] of (obj.pages as unknown[]).entries()) {
      const entry = (typeof e === 'object' && e !== null ? e : { data: e }) as Record<
        string,
        unknown
      >
      const id = typeof entry.id === 'string' ? entry.id : `lost-${i}`
      const updatedAt = typeof entry.updatedAt === 'number' ? entry.updatedAt : 0
      const parsed = typeof entry.id === 'string' ? parsePage(entry.data) : { ok: false as const }
      if (!parsed.ok) {
        pages.push({
          id,
          title: typeof entry.title === 'string' ? entry.title : 'Trang lỗi',
          level: 1,
          updatedAt,
          data: typeof e === 'object' && e !== null && 'data' in e ? entry.data : e,
          broken: true,
        })
        continue
      }
      pages.push({
        id,
        title: parsed.page.title,
        level: parsed.page.level,
        updatedAt,
        data: entry.data,
      })
    }
  }
  const currentId =
    typeof obj.currentId === 'string' && pages.some((p) => p.id === obj.currentId)
      ? obj.currentId
      : null
  return { version: LIBRARY_VERSION, currentId, pages }
}

/** Write the library. Returns false when storage is full or unavailable. */
export function saveLibrary(kv: KV, lib: Library): boolean {
  try {
    kv.setItem(STORAGE_KEY, JSON.stringify(lib))
    return true
  } catch {
    return false
  }
}
