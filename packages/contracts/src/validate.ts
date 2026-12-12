/**
 * Tiny hand-written validation kit shared by the API contracts (same style as `parseStoredPage`:
 * no schema library, never throws to the caller). Parsers are written with `readers` that throw an
 * internal `Bad`; `run` turns that into a `Parsed` result.
 */

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }

class Bad extends Error {}

export const bad = (path: string, expected: string): never => {
  throw new Bad(`${path}: ${expected}`)
}

/** Run a throwing reader and return a result value. Any non-`Bad` error is a programming bug and rethrown. */
export function run<T>(read: () => T): Parsed<T> {
  try {
    return { ok: true, value: read() }
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.message }
    throw e
  }
}

export type Rec = Record<string, unknown>

export function rec(v: unknown, path: string): Rec {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return bad(path, 'expected object')
  return v as Rec
}

/** Trimmed text; whitespace-only counts as empty, so it fails when `min` >= 1. */
export function str(v: unknown, path: string, max = 200, min = 1): string {
  if (typeof v !== 'string') return bad(path, 'expected string')
  const t = v.trim()
  if (t.length < min || t.length > max) return bad(path, `length must be ${min}..${max}`)
  return t
}

/** Opaque id: non-empty, bounded, no whitespace. */
export function id(v: unknown, path: string): string {
  const s = str(v, path, 100)
  if (/\s/.test(s)) return bad(path, 'id must not contain whitespace')
  return s
}

export function bool(v: unknown, path: string): boolean {
  return typeof v === 'boolean' ? v : bad(path, 'expected boolean')
}

export function int(v: unknown, path: string, lo: number, hi: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) {
    return bad(path, `expected integer ${lo}..${hi}`)
  }
  return v
}

export function oneOf<T extends string | number>(
  v: unknown,
  path: string,
  allowed: readonly T[],
): T {
  return (allowed as readonly unknown[]).includes(v)
    ? (v as T)
    : bad(path, `expected one of ${allowed.join('|')}`)
}

export function arr(v: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(v)) return bad(path, 'expected array')
  if (v.length > max) return bad(path, `at most ${max} items`)
  return v
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,3})?Z$/

export function isIsoTimestamp(v: unknown): v is string {
  if (typeof v !== 'string') return false
  const m = ISO.exec(v)
  if (!m) return false
  const [mo, d, h, mi, s] = m.slice(2, 7).map(Number) as [number, number, number, number, number]
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h <= 23 && mi <= 59 && s <= 59
}

export function iso(v: unknown, path: string): string {
  return isIsoTimestamp(v) ? v : bad(path, 'expected UTC ISO-8601 timestamp ending in Z')
}

/** Optional field: absent or undefined -> undefined; otherwise parsed (null is NOT accepted). */
export function opt<T>(
  o: Rec,
  key: string,
  read: (v: unknown, path: string) => T,
  at = '',
): T | undefined {
  const v = o[key]
  return v === undefined ? undefined : read(v, `${at}${key}`)
}

export const at = (base: string, key: string) => (base ? `${base}.${key}` : key)
