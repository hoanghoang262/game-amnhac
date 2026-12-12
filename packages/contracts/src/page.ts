import { isLevelId, isTicks, isTimeSig, type LevelId, type Ticks, type TimeSig } from './primitives'

/**
 * Stored / exported page format (a "notebook page" on disk or in a file).
 * Current version of the format; bump when the shape changes.
 * v1: measures only (a page was always fully built). v2: adds `build` (jigsaw pieces).
 */
export const FORMAT_VERSION = 2
export const FORMAT_KIND = 'vo-nhac-sang-tao'
export const DEFAULT_PAGE_TITLE = 'Trang không tên'
export const MAX_TITLE_LENGTH = 80

/** Format limits: a row holds MEASURES_PER_ROW measures; a page has at most MAX_ROWS rows. */
export const MAX_MEASURES = 8
export const MEASURES_PER_ROW = 4
export const MAX_ROWS = 2

export interface StoredNote {
  /** MIDI pitch, or null for a rest. */
  p: number | null
  /** Duration in eighth ticks. */
  d: Ticks
}

export interface StoredBuild {
  clefs: boolean[]
  sig: boolean
  end: boolean
}

/** A page as written by the app (always the current version). */
export interface StoredPage {
  kind: typeof FORMAT_KIND
  version: number
  title: string
  level: LevelId
  bpm: number
  timeSig: TimeSig
  build: StoredBuild
  measures: StoredNote[][]
}

/**
 * A page that passed the structural checks (shape, kinds, ranges of the raw values). Domain rules
 * (what a level allows) are checked by `packages/core`. `build` is null for a v1 page: those were
 * always fully built, so the reader derives it from the level. `bpm` is null when missing.
 */
export interface ParsedStoredPage {
  version: number
  title: string
  level: LevelId
  bpm: number | null
  timeSig: TimeSig
  build: StoredBuild | null
  /** Padded to whole rows for v1 pages. */
  measures: StoredNote[][]
}

export type StoredParseResult = { ok: true; page: ParsedStoredPage } | { ok: false; error: string }

const fail = (error: string): StoredParseResult => ({ ok: false, error })

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Structural validation of unknown data (from storage or an imported file). Never throws. */
export function parseStoredPage(data: unknown): StoredParseResult {
  if (!isObject(data)) return fail('Tệp không đúng định dạng.')
  if (data.kind !== FORMAT_KIND) return fail('Đây không phải tệp của Vở nhạc sáng tạo.')
  const version = data.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return fail('Thiếu số phiên bản của tệp.')
  }
  if (version > FORMAT_VERSION) return fail('Tệp được tạo bởi phiên bản mới hơn.')
  const level = data.level
  if (!isLevelId(level)) return fail('Lớp không hợp lệ.')
  const timeSig = data.timeSig
  if (!isTimeSig(timeSig)) return fail('Nhịp không hợp lệ.')
  const rawMeasures = data.measures
  if (!Array.isArray(rawMeasures)) return fail('Thiếu các ô nhịp.')
  if (rawMeasures.length > MAX_MEASURES) return fail('Số ô nhịp không hợp lệ.')
  const legacy = version < 2
  let measuresIn = rawMeasures as unknown[]
  if (legacy) {
    // v1 pages were always fully built: pad to whole rows.
    if (measuresIn.length < 1) return fail('Số ô nhịp không hợp lệ.')
    const rows = Math.ceil(measuresIn.length / MEASURES_PER_ROW)
    measuresIn = [
      ...measuresIn,
      ...Array.from({ length: rows * MEASURES_PER_ROW - measuresIn.length }, () => []),
    ]
  } else if (measuresIn.length % MEASURES_PER_ROW !== 0) {
    return fail('Số ô nhịp không hợp lệ.')
  }
  const rowTotal = measuresIn.length / MEASURES_PER_ROW
  if (rowTotal > MAX_ROWS) return fail('Số ô nhịp không hợp lệ.')
  let build: StoredBuild | null = null
  if (!legacy) {
    const b = data.build
    if (!isObject(b)) return fail('Thiếu các mảnh ghép.')
    const clefs = b.clefs
    if (!Array.isArray(clefs) || clefs.length !== rowTotal) return fail('Thiếu các mảnh ghép.')
    if (
      !clefs.every((c) => typeof c === 'boolean') ||
      typeof b.sig !== 'boolean' ||
      typeof b.end !== 'boolean'
    ) {
      return fail('Các mảnh ghép không hợp lệ.')
    }
    build = { clefs: clefs as boolean[], sig: b.sig, end: b.end }
    if (rowTotal === 0 && (build.sig || build.end)) return fail('Các mảnh ghép không hợp lệ.')
  }
  const measures: StoredNote[][] = []
  for (const rawMeasure of measuresIn) {
    if (!Array.isArray(rawMeasure)) return fail('Ô nhịp không hợp lệ.')
    const notes: StoredNote[] = []
    for (const raw of rawMeasure as unknown[]) {
      if (!isObject(raw)) return fail('Nốt nhạc không hợp lệ.')
      const p = raw.p
      const d = raw.d
      if (!isTicks(d)) return fail('Trường độ nốt không hợp lệ.')
      if (p !== null && !Number.isInteger(p)) {
        return fail('Cao độ nốt không hợp lệ hoặc nằm ngoài âm vực của lớp này.')
      }
      notes.push({ p: p as number | null, d })
    }
    measures.push(notes)
  }
  const bpm = data.bpm
  const title = data.title
  return {
    ok: true,
    page: {
      version,
      title: typeof title === 'string' ? title.slice(0, MAX_TITLE_LENGTH) : DEFAULT_PAGE_TITLE,
      level,
      bpm: typeof bpm === 'number' && Number.isFinite(bpm) ? bpm : null,
      timeSig,
      build,
      measures,
    },
  }
}
