import {
  FORMAT_KIND,
  FORMAT_VERSION,
  parseStoredPage,
  type StoredBuild,
  type StoredPage,
} from '@vonhac/contracts'
import { allowedTicks, canWrite, LEVELS, type LevelId, slotsPerMeasure } from './levels'
import { type Note, newNoteId } from './note'
import { type Build, MEASURES_PER_ROW, type Piece, usedTicks } from './piece'
import { clampBpm, DEFAULT_BPM } from './timeline'
import { measureTicks } from './timesig'

export { FORMAT_KIND, FORMAT_VERSION }

export interface NotebookPage {
  title: string
  level: LevelId
  bpm: number
  piece: Piece
}

export function toStored(page: NotebookPage): StoredPage {
  return {
    kind: FORMAT_KIND,
    version: FORMAT_VERSION,
    title: page.title,
    level: page.level,
    bpm: page.bpm,
    timeSig: page.piece.timeSig,
    build: page.piece.build,
    measures: page.piece.measures.map((m) => m.map((n) => ({ p: n.midi, d: n.ticks }))),
  }
}

export function serializePage(page: NotebookPage): string {
  return JSON.stringify(toStored(page), null, 2)
}

export type ParseResult = { ok: true; page: NotebookPage } | { ok: false; error: string }

const fail = (error: string): ParseResult => ({ ok: false, error })

/**
 * Validate unknown data (from localStorage or an imported file) into a page. Never throws.
 * The shape is checked by `parseStoredPage` (contracts); what each level allows is checked here.
 */
export function parsePage(data: unknown): ParseResult {
  const parsed = parseStoredPage(data)
  if (!parsed.ok) return fail(parsed.error)
  const stored = parsed.page
  const level = LEVELS[stored.level]
  if (!level.timeSigs.includes(stored.timeSig))
    return fail('Nhịp này không dùng được ở lớp đã chọn.')
  const rowTotal = stored.measures.length / MEASURES_PER_ROW
  let build: Build
  if (stored.build === null) {
    build = { clefs: Array.from({ length: rowTotal }, () => true), sig: true, end: level.staff }
  } else {
    const b: StoredBuild = stored.build
    build = { clefs: b.clefs, sig: b.sig, end: b.end }
    if (build.sig && level.staff && !build.clefs[0]) return fail('Số chỉ nhịp cần có khoá Son.')
  }
  const cap = measureTicks(stored.timeSig)
  const measures: Note[][] = []
  for (const [mi, rawMeasure] of stored.measures.entries()) {
    const notes: Note[] = []
    for (const { p, d } of rawMeasure) {
      if (p !== null && !canWrite(stored.level, p)) {
        return fail('Cao độ nốt không hợp lệ hoặc nằm ngoài âm vực của lớp này.')
      }
      if (!allowedTicks(stored.level, p === null).includes(d)) {
        return fail('Trường độ này không dùng được ở lớp đã chọn.')
      }
      notes.push({ id: newNoteId(), midi: p, ticks: d })
    }
    if (usedTicks(notes) > cap) return fail('Có ô nhịp bị tràn.')
    if (
      level.staff &&
      notes.length > 0 &&
      !(build.sig && build.clefs[Math.floor(mi / MEASURES_PER_ROW)])
    ) {
      return fail('Có nốt nằm ở dòng chưa đủ khoá Son hoặc số chỉ nhịp.')
    }
    // Lớp 1 is a bead row: a measure is either untouched or has exactly its slots.
    if (level.id === 1 && notes.length !== 0 && notes.length !== slotsPerMeasure(stored.timeSig)) {
      return fail('Hàng hạt nhạc không đúng số ô.')
    }
    measures.push(notes)
  }
  const bpm = stored.bpm === null ? DEFAULT_BPM : clampBpm(stored.bpm)
  return {
    ok: true,
    page: {
      title: stored.title,
      level: stored.level,
      bpm,
      piece: { timeSig: stored.timeSig, measures, build },
    },
  }
}

/** Parse JSON text. Never throws. */
export function parsePageJson(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail('Không đọc được tệp JSON.')
  }
  return parsePage(data)
}
