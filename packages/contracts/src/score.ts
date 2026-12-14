import { FORMAT_KIND, MAX_TITLE_LENGTH, type ParsedStoredPage, parseStoredPage } from './page'

/**
 * Score: stored format v6 of the creative music studio (see docs/contracts/score.md).
 * Ticks are SIXTEENTH notes (quarter = 4). v1/v2 notebook pages and v3..v5 scores are migrated by
 * `parseStoredScore`.
 * The old `TimeSig` ('2/4' | '3/4') of the notebook keeps its name; the score one is `ScoreTimeSig`.
 */
export const SCORE_FORMAT_VERSION = 6
export const DEFAULT_SCORE_TITLE = 'Bài hát mới'

export type ScoreTimeSig = '2/4' | '3/4' | '4/4'
export const SCORE_TIME_SIGS: readonly ScoreTimeSig[] = ['2/4', '3/4', '4/4']
export type KeySig = 'C' | 'G' | 'F' | 'D'
export const KEY_SIGS: readonly KeySig[] = ['C', 'G', 'F', 'D']
export type PercId =
  | 'trong'
  | 'thanh-phach'
  | 'song-loan'
  | 'triangle'
  | 'tambourine'
  | 'maracas'
  | 'vo-tay'
  | 'giam-chan'
export const PERC_IDS: readonly PercId[] = [
  'trong',
  'thanh-phach',
  'song-loan',
  'triangle',
  'tambourine',
  'maracas',
  'vo-tay',
  'giam-chan',
]
export type MelodyInstrument = 'piano' | 'sao' | 'xylophone' | 'dan-bau'
export const MELODY_INSTRUMENTS: readonly MelodyInstrument[] = [
  'piano',
  'sao',
  'xylophone',
  'dan-bau',
]
/** Active surface in the instrument playground draft (melodic instrument or percussion). */
export type DraftSurface = MelodyInstrument | 'percussion'
export const DRAFT_SURFACES: readonly DraftSurface[] = [...MELODY_INSTRUMENTS, 'percussion']

export type AccidentalKind = 'sharp' | 'flat' | 'natural'
export const ACCIDENTAL_KINDS: readonly AccidentalKind[] = ['sharp', 'flat', 'natural']

export type ColumnGrid = 3 | 4

export type ScorePreset = 'lop1' | 'lop2' | 'lop3'
export const SCORE_PRESETS: readonly ScorePreset[] = ['lop1', 'lop2', 'lop3']

export type DecorTheme = 'meadow' | 'festival' | 'minimal'
export const DECOR_THEMES: readonly DecorTheme[] = ['meadow', 'festival', 'minimal']
export const DEFAULT_DECOR_THEME: DecorTheme = 'meadow'

export type DecorStickerKind =
  | 'note'
  | 'flower'
  | 'sun'
  | 'star'
  | 'bird'
  | 'butterfly'
  | 'cloud'
  | 'rainbow'
  | 'drum'
  | 'piano'
  | 'heart'
  | 'leaf'
  | 'hand-do'
  | 'hand-re'
  | 'hand-mi'
  | 'hand-pha'
  | 'hand-son'
  | 'hand-la'
  | 'hand-si'
export const DECOR_STICKER_KINDS: readonly DecorStickerKind[] = [
  'note',
  'flower',
  'sun',
  'star',
  'bird',
  'butterfly',
  'cloud',
  'rainbow',
  'drum',
  'piano',
  'heart',
  'leaf',
  'hand-do',
  'hand-re',
  'hand-mi',
  'hand-pha',
  'hand-son',
  'hand-la',
  'hand-si',
]

export interface DecorStroke {
  id: string
  /** CSS color string (hex, rgb/rgba, hsl/hsla, or simple named color). */
  color: string
  /** Brush stroke width (1..40). */
  width: number
  /** Polyline coordinates `[x, y]`. */
  points: [number, number][]
}

export interface DecorSticker {
  id: string
  kind: DecorStickerKind
  x: number
  y: number
  scale: number
  rot: number
}

export interface ScoreDecor {
  theme: DecorTheme
  strokes: DecorStroke[]
  stickers: DecorSticker[]
}

export const defaultScoreDecor = (theme: DecorTheme = DEFAULT_DECOR_THEME): ScoreDecor => ({
  theme,
  strokes: [],
  stickers: [],
})

export const BOOK_PAGE_WIDTH = 1200
export const BOOK_PAGE_HEIGHT = 760
export const MIN_BOOK_X = -500
export const MAX_BOOK_X = 1700
export const MIN_BOOK_Y = -500
export const MAX_BOOK_Y = 1260

export type BookBrushKind = 'pen' | 'crayon' | 'watercolor' | 'magic'
export const BOOK_BRUSH_KINDS: readonly BookBrushKind[] = ['pen', 'crayon', 'watercolor', 'magic']

export type BookShapeKind = 'line' | 'circle' | 'rect' | 'star' | 'heart' | 'cloud'
export const BOOK_SHAPE_KINDS: readonly BookShapeKind[] = [
  'line',
  'circle',
  'rect',
  'star',
  'heart',
  'cloud',
]

export type BookBackdropId = 'cream' | 'floral-frame' | 'meadow' | 'festival' | 'dotted'
export const BOOK_BACKDROP_IDS: readonly BookBackdropId[] = [
  'cream',
  'floral-frame',
  'meadow',
  'festival',
  'dotted',
]

export interface BookStroke {
  id: string
  brush: BookBrushKind
  color: string
  width: number
  /** Integer polyline coordinates `[x, y]` in `BOOK_PAGE_WIDTH x BOOK_PAGE_HEIGHT` space. */
  points: [number, number][]
}

export interface BookShape {
  id: string
  kind: BookShapeKind
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  fill?: string
  width: number
}

export interface BookSticker {
  id: string
  kind: DecorStickerKind
  x: number
  y: number
  scale: number
  rot: number
  flipX?: boolean
}

export interface BookPage {
  id: string
  kind: 'art'
  title: string
  backdrop: BookBackdropId
  strokes: BookStroke[]
  shapes: BookShape[]
  stickers: BookSticker[]
}

export interface ScoreNote {
  /** Written MIDI pitch (a natural, 48..84); key signature or `acc` is applied at playback. null = rest. */
  p: number | null
  /** Duration in sixteenths. */
  d: number
  /** Explicit accidental override on this written pitch (forbidden on rests). */
  acc?: AccidentalKind
  /** Tied to the next note (same sounding pitch in key). */
  tie?: true
  /** One syllable per verse (null = none). */
  lyric?: (string | null)[]
}
export interface MelodyTrack {
  id: string
  instrument: MelodyInstrument
  bars: ScoreNote[][]
}
export interface RhythmHit {
  d: number
  rest?: true
  syllable?: string
}
export interface RhythmRow {
  id: string
  instrument: PercId
  bars: RhythmHit[][]
}
export interface MusicBookPage {
  id: string
  title: string
  timeSig: ScoreTimeSig
  key: KeySig
  tempoWord?: string
  bpm: number
  pickupTicks: number
  verses: 1 | 2 | 3
  melody: { instrument: MelodyInstrument; bars: ScoreNote[][] }
  extraMelodies: MelodyTrack[]
  rhythm: RhythmRow[]
  transpose: number
  volumes: { melody: number; rows: Record<string, number> }
  showLyrics: boolean
  showNoteNames: boolean
  showHandSigns?: boolean
  showPercIcons?: boolean
  hideMelodyBadge?: boolean
  lineBars?: number[]
  lineInstruments?: (MelodyInstrument | null)[]
  columnGrid?: ColumnGrid
}

export interface Score {
  version: 6
  title: string
  preset: ScorePreset
  timeSig: ScoreTimeSig
  key: KeySig
  tempoWord?: string
  bpm: number
  /** 0 = none. Otherwise `melody.bars[0]` (and bar 0 of each track/row) is the pickup bar of this length. */
  pickupTicks: number
  verses: 1 | 2 | 3
  melody: { instrument: MelodyInstrument; bars: ScoreNote[][] }
  /** Up to `MAX_EXTRA_MELODIES` additional simultaneous melodic instrument tracks (default `[]`). */
  extraMelodies: MelodyTrack[]
  rhythm: RhythmRow[]
  transpose: number
  volumes: { melody: number; rows: Record<string, number> }
  /** Whether lyric lanes are shown under the staff (false by default on blank scores). */
  showLyrics: boolean
  /** Whether Vietnamese solfège names (Đô/Rê/Mi/Pha/Son/La/Si) are shown on noteheads. */
  showNoteNames: boolean
  /** Whether Kodály / Curwen Solfège hand signs are shown beneath melody notes (CT GDPT 2018). */
  showHandSigns?: boolean
  /** Whether colorful percussion beat icons are shown beneath rhythm hits. */
  showPercIcons?: boolean
  /** When true, primary melody staff renders clean without a forced default instrument box until assigned. */
  hideMelodyBadge?: boolean
  /** Optional per-line normal bar counts (each 1..MAX_LINE_BARS, summing to normal bar count). */
  lineBars?: number[]
  /** Optional per-line melodic instrument override (`null` = clean unassigned textbook staff). */
  lineInstruments?: (MelodyInstrument | null)[]
  /** Sheet theme, background watercolour brush strokes, and decorative stickers. */
  decor: ScoreDecor
  /** Optional master column grid density (3 or 4 normal bars per line). */
  columnGrid?: ColumnGrid
  /** Multi-page creative art pages bound alongside the music sheet. */
  bookPages: BookPage[]
  /** Optional additional/stored music sheet pages in a multi-music-page workbook. */
  musicPages?: MusicBookPage[]
  /** Active music page id when `musicPages` has entries. */
  activeMusicPageId?: string
}
/** What is written to disk / localStorage: a Score plus the shared file kind. */
export type StoredScore = Score & { kind: typeof FORMAT_KIND }

export const MAX_SCORE_BARS = 32
export const MAX_EXTRA_MELODIES = 2
export const MAX_RHYTHM_ROWS = 3
export const MAX_VERSES = 3
/** Comfortable classroom treble-staff range (A3..G5); preserved unchanged for existing consumers (M2). */
export const MIN_PITCH = 57
export const MAX_PITCH = 79
/** Full writable natural pitch range (C3..C6) accepted by Score v5 storage and core ops (M2). */
export const MIN_WRITTEN_PITCH = 48
export const MAX_WRITTEN_PITCH = 84
export const MIN_TRANSPOSE = -6
export const MAX_TRANSPOSE = 6
export const MIN_SCORE_BPM = 30
export const MAX_SCORE_BPM = 240
export const DEFAULT_SCORE_BPM = 80
export const DEFAULT_VOLUME = 0.8
export const MAX_SYLLABLE_LENGTH = 24
export const TICKS_PER_QUARTER = 4
/** Every duration a note or hit may have (sixteenths): 16th, 8th, dotted 8th, quarter, dotted quarter, half, dotted half, whole. */
export const SCORE_DURATIONS: readonly number[] = [1, 2, 3, 4, 6, 8, 12, 16]

export const MAX_DECOR_STROKES = 200
export const MAX_DECOR_POINTS_PER_STROKE = 500
export const MAX_DECOR_STICKERS = 60
export const MIN_DECOR_STROKE_WIDTH = 1
export const MAX_DECOR_STROKE_WIDTH = 40
export const MIN_DECOR_STICKER_SCALE = 0.25
export const MAX_DECOR_STICKER_SCALE = 3
export const MIN_DECOR_STICKER_ROT = -180
export const MAX_DECOR_STICKER_ROT = 180
export const MAX_DECOR_ID_LENGTH = 32
export const MAX_DECOR_COLOR_LENGTH = 32
export const MIN_DECOR_COORD = -2000
export const MAX_DECOR_COORD = 20000

export const MAX_BOOK_PAGES = 8
export const MAX_MUSIC_PAGES = 8
export const MAX_LINE_BARS = 8
export const MAX_BOOK_STROKES_PER_PAGE = 200
export const MAX_BOOK_POINTS_PER_STROKE = 400
export const MAX_BOOK_POINTS_TOTAL = 24_000
export const MAX_BOOK_SHAPES_PER_PAGE = 80
export const MAX_BOOK_STICKERS_PER_PAGE = 60
export const MAX_BOOK_TITLE_LENGTH = 40

const DECOR_ID_RX = /^[a-zA-Z0-9_-]{1,32}$/
const DECOR_COLOR_RX = /^(#[0-9a-fA-F]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\)|[a-zA-Z]{3,20})$/

/** Capacity of a full bar in sixteenths: 2/4 -> 8, 3/4 -> 12, 4/4 -> 16. */
export function barCapacity(sig: ScoreTimeSig): number {
  return sig === '2/4' ? 8 : sig === '3/4' ? 12 : 16
}

export function isScoreTimeSig(v: unknown): v is ScoreTimeSig {
  return v === '2/4' || v === '3/4' || v === '4/4'
}
export function isKeySig(v: unknown): v is KeySig {
  return v === 'C' || v === 'G' || v === 'F' || v === 'D'
}
export function isPercId(v: unknown): v is PercId {
  return typeof v === 'string' && (PERC_IDS as readonly string[]).includes(v)
}
export function isMelodyInstrument(v: unknown): v is MelodyInstrument {
  return typeof v === 'string' && (MELODY_INSTRUMENTS as readonly string[]).includes(v)
}
export function isDraftSurface(v: unknown): v is DraftSurface {
  return v === 'percussion' || isMelodyInstrument(v)
}
export function isAccidentalKind(v: unknown): v is AccidentalKind {
  return v === 'sharp' || v === 'flat' || v === 'natural'
}
export function isColumnGrid(v: unknown): v is ColumnGrid {
  return v === 3 || v === 4
}
export function isBookBrushKind(v: unknown): v is BookBrushKind {
  return typeof v === 'string' && (BOOK_BRUSH_KINDS as readonly string[]).includes(v)
}
export function isBookShapeKind(v: unknown): v is BookShapeKind {
  return typeof v === 'string' && (BOOK_SHAPE_KINDS as readonly string[]).includes(v)
}
export function isBookBackdropId(v: unknown): v is BookBackdropId {
  return typeof v === 'string' && (BOOK_BACKDROP_IDS as readonly string[]).includes(v)
}
export function isBookX(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= MIN_BOOK_X && v <= MAX_BOOK_X
}
export function isBookY(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= MIN_BOOK_Y && v <= MAX_BOOK_Y
}
export function isScorePreset(v: unknown): v is ScorePreset {
  return v === 'lop1' || v === 'lop2' || v === 'lop3'
}
export function isDecorTheme(v: unknown): v is DecorTheme {
  return v === 'meadow' || v === 'festival' || v === 'minimal'
}
export function isDecorStickerKind(v: unknown): v is DecorStickerKind {
  return typeof v === 'string' && (DECOR_STICKER_KINDS as readonly string[]).includes(v)
}
export function isDecorId(v: unknown): v is string {
  return typeof v === 'string' && DECOR_ID_RX.test(v)
}
export function isDecorColor(v: unknown): v is string {
  return typeof v === 'string' && v.length <= MAX_DECOR_COLOR_LENGTH && DECOR_COLOR_RX.test(v)
}
export function isDecorCoord(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= MIN_DECOR_COORD && v <= MAX_DECOR_COORD
}
export function isScoreDuration(v: unknown): v is number {
  return typeof v === 'number' && SCORE_DURATIONS.includes(v)
}
/** A writable pitch: a natural note (white key) in C3..C6 (48..84). */
export function isWrittenPitch(v: unknown): v is number {
  if (
    typeof v !== 'number' ||
    !Number.isInteger(v) ||
    v < MIN_WRITTEN_PITCH ||
    v > MAX_WRITTEN_PITCH
  ) {
    return false
  }
  return ![1, 3, 6, 8, 10].includes(((v % 12) + 12) % 12)
}

/** Capacity in sixteenths of bar `i` (the pickup bar holds `pickupTicks`). */
export function scoreBarCapacity(s: Pick<Score, 'timeSig' | 'pickupTicks'>, bar: number): number {
  return s.pickupTicks > 0 && bar === 0 ? s.pickupTicks : barCapacity(s.timeSig)
}

export type ScoreParseResult = { ok: true; score: Score } | { ok: false; error: string }

const fail = (error: string): ScoreParseResult => ({ ok: false, error })
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const SOLFEGE_TOKENS = new Set(['đô', 'rê', 'mi', 'pha', 'fa', 'son', 'la', 'si'])

const isSolfegeToken = (s: string): boolean => SOLFEGE_TOKENS.has(s.trim().toLowerCase())

/**
 * True when a v3 score has at least one real sung lyric (any lyric on verse > 0, or any verse-0
 * syllable that is not a pure Vietnamese solfège token). Old v3 examples stored solfège in
 * `lyric[0]`, so migrating them with `showLyrics: false` avoids duplicating `showNoteNames` while
 * keeping the underlying lyric data intact.
 */
const hasNonSolfegeLyric = (bars: readonly ScoreNote[][]): boolean => {
  let foundAny = false
  let allVerse0Solfege = true
  for (const bar of bars) {
    for (const n of bar) {
      if (!n.lyric) continue
      for (let v = 0; v < n.lyric.length; v++) {
        const s = n.lyric[v]
        if (typeof s !== 'string') continue
        const trimmed = s.trim()
        if (trimmed === '') continue
        foundAny = true
        if (v > 0 || !isSolfegeToken(trimmed)) {
          allVerse0Solfege = false
        }
      }
    }
  }
  return foundAny && !allVerse0Solfege
}

/**
 * Structural validation of unknown data (storage or an imported file) into a v5 Score. Accepts v5
 * and migrates v1/v2 notebook pages and v3/v4 scores. Never throws.
 *
 * M1: Validates written natural pitch `p` in 48..84 and `acc ∈ AccidentalKind` only; never rejects
 * a stored score based on key-dependent or accidental sounding-range combinations.
 */
export function parseStoredScore(data: unknown): ScoreParseResult {
  try {
    return parseUnsafe(data)
  } catch {
    return fail('Tệp không đọc được.')
  }
}

function parseUnsafe(data: unknown): ScoreParseResult {
  if (!isObject(data)) return fail('Tệp không đúng định dạng.')
  if (data.kind !== FORMAT_KIND) return fail('Đây không phải tệp của Vở nhạc sáng tạo.')
  const version = data.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return fail('Thiếu số phiên bản của tệp.')
  }
  if (version > SCORE_FORMAT_VERSION) return fail('Tệp được tạo bởi phiên bản mới hơn.')
  if (version < 3) {
    const old = parseStoredPage(data)
    return old.ok ? migrateStoredPage(old.page) : fail(old.error)
  }
  return parseV3ToV5(data, version)
}

/** Migration of a parsed v1/v2 notebook page: eighth ticks x2, level -> preset, one melody track. */
export function migrateStoredPage(page: ParsedStoredPage): ScoreParseResult {
  const cap = barCapacity(page.timeSig)
  const bars: ScoreNote[][] = []
  for (const m of page.measures) {
    const notes: ScoreNote[] = []
    let used = 0
    for (const n of m) {
      const d = n.d * 2
      if (n.p !== null && !isWrittenPitch(n.p)) return fail('Cao độ nốt không hợp lệ.')
      used += d
      notes.push({ p: n.p, d })
    }
    if (used > cap) return fail('Ô nhịp quá đầy.')
    bars.push(notes)
  }
  if (bars.length === 0) bars.push([])
  if (bars.length > MAX_SCORE_BARS) return fail('Số ô nhịp không hợp lệ.')
  return {
    ok: true,
    score: {
      version: SCORE_FORMAT_VERSION,
      title: page.title,
      preset: page.level === 1 ? 'lop1' : page.level === 2 ? 'lop2' : 'lop3',
      timeSig: page.timeSig,
      key: 'C',
      bpm:
        page.bpm === null
          ? DEFAULT_SCORE_BPM
          : clamp(Math.round(page.bpm), MIN_SCORE_BPM, MAX_SCORE_BPM),
      pickupTicks: 0,
      verses: 1,
      melody: { instrument: 'piano', bars },
      extraMelodies: [],
      rhythm: [],
      transpose: 0,
      volumes: { melody: DEFAULT_VOLUME, rows: {} },
      showLyrics: false,
      showNoteNames: true,
      decor: defaultScoreDecor(),
      bookPages: [],
    },
  }
}

function parseDecor(raw: unknown): { ok: true; decor: ScoreDecor } | { ok: false; error: string } {
  if (!isObject(raw)) return { ok: false, error: 'Trang trí không hợp lệ.' }
  if (!isDecorTheme(raw.theme)) return { ok: false, error: 'Chủ đề trang trí không hợp lệ.' }

  if (!Array.isArray(raw.strokes) || raw.strokes.length > MAX_DECOR_STROKES) {
    return { ok: false, error: 'Nét vẽ trang trí không hợp lệ.' }
  }
  const strokes: DecorStroke[] = []
  const strokeIds = new Set<string>()
  for (const item of raw.strokes as unknown[]) {
    if (!isObject(item)) return { ok: false, error: 'Nét vẽ trang trí không hợp lệ.' }
    if (!isDecorId(item.id) || strokeIds.has(item.id)) {
      return { ok: false, error: 'Nét vẽ trang trí không hợp lệ.' }
    }
    strokeIds.add(item.id)
    if (!isDecorColor(item.color)) return { ok: false, error: 'Màu nét vẽ không hợp lệ.' }
    if (
      !isNum(item.width) ||
      item.width < MIN_DECOR_STROKE_WIDTH ||
      item.width > MAX_DECOR_STROKE_WIDTH
    ) {
      return { ok: false, error: 'Cỡ nét vẽ không hợp lệ.' }
    }
    if (
      !Array.isArray(item.points) ||
      item.points.length < 1 ||
      item.points.length > MAX_DECOR_POINTS_PER_STROKE
    ) {
      return { ok: false, error: 'Toạ độ nét vẽ không hợp lệ.' }
    }
    const points: [number, number][] = []
    for (const pt of item.points as unknown[]) {
      if (!Array.isArray(pt) || pt.length !== 2 || !isDecorCoord(pt[0]) || !isDecorCoord(pt[1])) {
        return { ok: false, error: 'Toạ độ nét vẽ không hợp lệ.' }
      }
      points.push([pt[0], pt[1]])
    }
    strokes.push({ id: item.id, color: item.color, width: item.width, points })
  }

  if (!Array.isArray(raw.stickers) || raw.stickers.length > MAX_DECOR_STICKERS) {
    return { ok: false, error: 'Hình dán trang trí không hợp lệ.' }
  }
  const stickers: DecorSticker[] = []
  const stickerIds = new Set<string>()
  for (const item of raw.stickers as unknown[]) {
    if (!isObject(item)) return { ok: false, error: 'Hình dán trang trí không hợp lệ.' }
    if (!isDecorId(item.id) || stickerIds.has(item.id)) {
      return { ok: false, error: 'Hình dán trang trí không hợp lệ.' }
    }
    stickerIds.add(item.id)
    if (!isDecorStickerKind(item.kind)) return { ok: false, error: 'Loại hình dán không hợp lệ.' }
    if (!isDecorCoord(item.x) || !isDecorCoord(item.y)) {
      return { ok: false, error: 'Vị trí hình dán không hợp lệ.' }
    }
    if (
      !isNum(item.scale) ||
      item.scale < MIN_DECOR_STICKER_SCALE ||
      item.scale > MAX_DECOR_STICKER_SCALE
    ) {
      return { ok: false, error: 'Kích thước hình dán không hợp lệ.' }
    }
    if (!isNum(item.rot) || item.rot < MIN_DECOR_STICKER_ROT || item.rot > MAX_DECOR_STICKER_ROT) {
      return { ok: false, error: 'Góc xoay hình dán không hợp lệ.' }
    }
    stickers.push({
      id: item.id,
      kind: item.kind,
      x: item.x,
      y: item.y,
      scale: item.scale,
      rot: item.rot,
    })
  }

  return { ok: true, decor: { theme: raw.theme, strokes, stickers } }
}

function parseBookPages(
  raw: unknown,
): { ok: true; bookPages: BookPage[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length > MAX_BOOK_PAGES) {
    return { ok: false, error: 'Trang vẽ không hợp lệ.' }
  }
  const pages: BookPage[] = []
  const pageIds = new Set<string>()
  let totalPoints = 0
  for (const item of raw as unknown[]) {
    if (!isObject(item)) return { ok: false, error: 'Trang vẽ không hợp lệ.' }
    if (!isDecorId(item.id) || pageIds.has(item.id)) {
      return { ok: false, error: 'Trang vẽ không hợp lệ.' }
    }
    pageIds.add(item.id)
    if (item.kind !== 'art') return { ok: false, error: 'Loại trang vẽ không hợp lệ.' }
    if (typeof item.title !== 'string')
      return { ok: false, error: 'Tiêu đề trang vẽ không hợp lệ.' }
    if (!isBookBackdropId(item.backdrop)) return { ok: false, error: 'Nền trang vẽ không hợp lệ.' }

    if (!Array.isArray(item.strokes) || item.strokes.length > MAX_BOOK_STROKES_PER_PAGE) {
      return { ok: false, error: 'Nét vẽ trang vẽ không hợp lệ.' }
    }
    const strokes: BookStroke[] = []
    const strokeIds = new Set<string>()
    for (const rawStroke of item.strokes as unknown[]) {
      if (!isObject(rawStroke)) return { ok: false, error: 'Nét vẽ trang vẽ không hợp lệ.' }
      if (!isDecorId(rawStroke.id) || strokeIds.has(rawStroke.id)) {
        return { ok: false, error: 'Nét vẽ trang vẽ không hợp lệ.' }
      }
      strokeIds.add(rawStroke.id)
      if (!isBookBrushKind(rawStroke.brush)) return { ok: false, error: 'Loại cọ không hợp lệ.' }
      if (!isDecorColor(rawStroke.color)) return { ok: false, error: 'Màu nét vẽ không hợp lệ.' }
      if (
        !isNum(rawStroke.width) ||
        rawStroke.width < MIN_DECOR_STROKE_WIDTH ||
        rawStroke.width > MAX_DECOR_STROKE_WIDTH
      ) {
        return { ok: false, error: 'Cỡ nét vẽ không hợp lệ.' }
      }
      if (
        !Array.isArray(rawStroke.points) ||
        rawStroke.points.length < 1 ||
        rawStroke.points.length > MAX_BOOK_POINTS_PER_STROKE
      ) {
        return { ok: false, error: 'Toạ độ nét vẽ không hợp lệ.' }
      }
      totalPoints += rawStroke.points.length
      if (totalPoints > MAX_BOOK_POINTS_TOTAL) {
        return { ok: false, error: 'Vượt giới hạn nét vẽ của vở.' }
      }
      const points: [number, number][] = []
      for (const pt of rawStroke.points as unknown[]) {
        if (!Array.isArray(pt) || pt.length !== 2 || !isBookX(pt[0]) || !isBookY(pt[1])) {
          return { ok: false, error: 'Toạ độ nét vẽ không hợp lệ.' }
        }
        const rx = Math.round(pt[0])
        const ry = Math.round(pt[1])
        if (!isBookX(rx) || !isBookY(ry)) {
          return { ok: false, error: 'Toạ độ nét vẽ không hợp lệ.' }
        }
        points.push([rx, ry])
      }
      strokes.push({
        id: rawStroke.id,
        brush: rawStroke.brush,
        color: rawStroke.color,
        width: rawStroke.width,
        points,
      })
    }

    if (!Array.isArray(item.shapes) || item.shapes.length > MAX_BOOK_SHAPES_PER_PAGE) {
      return { ok: false, error: 'Hình vẽ không hợp lệ.' }
    }
    const shapes: BookShape[] = []
    const shapeIds = new Set<string>()
    for (const rawShape of item.shapes as unknown[]) {
      if (!isObject(rawShape)) return { ok: false, error: 'Hình vẽ không hợp lệ.' }
      if (!isDecorId(rawShape.id) || shapeIds.has(rawShape.id)) {
        return { ok: false, error: 'Hình vẽ không hợp lệ.' }
      }
      shapeIds.add(rawShape.id)
      if (!isBookShapeKind(rawShape.kind)) return { ok: false, error: 'Loại hình vẽ không hợp lệ.' }
      if (
        !isBookX(rawShape.x1) ||
        !isBookY(rawShape.y1) ||
        !isBookX(rawShape.x2) ||
        !isBookY(rawShape.y2)
      ) {
        return { ok: false, error: 'Toạ độ hình vẽ không hợp lệ.' }
      }
      if (!isDecorColor(rawShape.color)) return { ok: false, error: 'Màu hình vẽ không hợp lệ.' }
      if (rawShape.fill !== undefined && !isDecorColor(rawShape.fill)) {
        return { ok: false, error: 'Màu tô hình vẽ không hợp lệ.' }
      }
      if (
        !isNum(rawShape.width) ||
        rawShape.width < MIN_DECOR_STROKE_WIDTH ||
        rawShape.width > MAX_DECOR_STROKE_WIDTH
      ) {
        return { ok: false, error: 'Cỡ nét hình vẽ không hợp lệ.' }
      }
      const shape: BookShape = {
        id: rawShape.id,
        kind: rawShape.kind,
        x1: Math.round(rawShape.x1),
        y1: Math.round(rawShape.y1),
        x2: Math.round(rawShape.x2),
        y2: Math.round(rawShape.y2),
        color: rawShape.color,
        width: rawShape.width,
      }
      if (rawShape.fill !== undefined) shape.fill = rawShape.fill
      shapes.push(shape)
    }

    if (!Array.isArray(item.stickers) || item.stickers.length > MAX_BOOK_STICKERS_PER_PAGE) {
      return { ok: false, error: 'Hình dán trang vẽ không hợp lệ.' }
    }
    const stickers: BookSticker[] = []
    const stickerIds = new Set<string>()
    for (const rawSticker of item.stickers as unknown[]) {
      if (!isObject(rawSticker)) return { ok: false, error: 'Hình dán trang vẽ không hợp lệ.' }
      if (!isDecorId(rawSticker.id) || stickerIds.has(rawSticker.id)) {
        return { ok: false, error: 'Hình dán trang vẽ không hợp lệ.' }
      }
      stickerIds.add(rawSticker.id)
      if (!isDecorStickerKind(rawSticker.kind)) {
        return { ok: false, error: 'Loại hình dán không hợp lệ.' }
      }
      if (!isBookX(rawSticker.x) || !isBookY(rawSticker.y)) {
        return { ok: false, error: 'Vị trí hình dán không hợp lệ.' }
      }
      if (
        !isNum(rawSticker.scale) ||
        rawSticker.scale < MIN_DECOR_STICKER_SCALE ||
        rawSticker.scale > MAX_DECOR_STICKER_SCALE
      ) {
        return { ok: false, error: 'Kích thước hình dán không hợp lệ.' }
      }
      if (
        !isNum(rawSticker.rot) ||
        rawSticker.rot < MIN_DECOR_STICKER_ROT ||
        rawSticker.rot > MAX_DECOR_STICKER_ROT
      ) {
        return { ok: false, error: 'Góc xoay hình dán không hợp lệ.' }
      }
      if (rawSticker.flipX !== undefined && typeof rawSticker.flipX !== 'boolean') {
        return { ok: false, error: 'Hình dán trang vẽ không hợp lệ.' }
      }
      const sticker: BookSticker = {
        id: rawSticker.id,
        kind: rawSticker.kind,
        x: Math.round(rawSticker.x),
        y: Math.round(rawSticker.y),
        scale: Math.round(rawSticker.scale * 100) / 100,
        rot: Math.round(rawSticker.rot * 100) / 100,
      }
      if (rawSticker.flipX === true) sticker.flipX = true
      stickers.push(sticker)
    }

    pages.push({
      id: item.id,
      kind: 'art',
      title: item.title.slice(0, MAX_BOOK_TITLE_LENGTH),
      backdrop: item.backdrop,
      strokes,
      shapes,
      stickers,
    })
  }
  return { ok: true, bookPages: pages }
}

function parseLineBars(
  raw: unknown,
  normalBars: number,
): { ok: true; lineBars: number[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_SCORE_BARS) {
    return { ok: false, error: 'Số ô theo dòng không hợp lệ.' }
  }
  const out: number[] = []
  let sum = 0
  for (const v of raw as unknown[]) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > MAX_LINE_BARS) {
      return { ok: false, error: 'Số ô theo dòng không hợp lệ.' }
    }
    out.push(v)
    sum += v
  }
  if (sum !== normalBars) {
    return { ok: false, error: 'Tổng số ô theo dòng không khớp với bản nhạc.' }
  }
  return { ok: true, lineBars: out }
}

function parseLineInstruments(
  raw: unknown,
  maxLen: number,
): { ok: true; lineInstruments: (MelodyInstrument | null)[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length > maxLen) {
    return { ok: false, error: 'Nhạc cụ từng dòng không hợp lệ.' }
  }
  const out: (MelodyInstrument | null)[] = []
  for (const v of raw as unknown[]) {
    if (v === null) out.push(null)
    else if (isMelodyInstrument(v)) out.push(v)
    else return { ok: false, error: 'Nhạc cụ từng dòng không hợp lệ.' }
  }
  return { ok: true, lineInstruments: out }
}

function parseSingleMusicBookPage(
  data: Record<string, unknown>,
  seenPageIds: Set<string>,
): { ok: true; page: MusicBookPage } | { ok: false; error: string } {
  if (!isDecorId(data.id) || seenPageIds.has(data.id)) {
    return { ok: false, error: 'Trang nhạc trong vở không hợp lệ.' }
  }
  seenPageIds.add(data.id)
  if (typeof data.title !== 'string')
    return { ok: false, error: 'Tiêu đề trang nhạc không hợp lệ.' }
  const { timeSig, key } = data
  if (!isScoreTimeSig(timeSig)) return { ok: false, error: 'Nhịp trang nhạc không hợp lệ.' }
  if (!isKeySig(key)) return { ok: false, error: 'Giọng trang nhạc không hợp lệ.' }
  const bpm = data.bpm
  if (!isNum(bpm) || bpm < MIN_SCORE_BPM || bpm > MAX_SCORE_BPM) {
    return { ok: false, error: 'Tốc độ trang nhạc không hợp lệ.' }
  }
  const cap = barCapacity(timeSig)
  const pickup = data.pickupTicks
  if (typeof pickup !== 'number' || !Number.isInteger(pickup) || pickup < 0 || pickup >= cap) {
    return { ok: false, error: 'Ô lấy đà trang nhạc không hợp lệ.' }
  }
  const verses = data.verses
  if (verses !== 1 && verses !== 2 && verses !== 3) {
    return { ok: false, error: 'Số lời trang nhạc không hợp lệ.' }
  }
  const transpose = data.transpose
  if (
    typeof transpose !== 'number' ||
    !Number.isInteger(transpose) ||
    transpose < MIN_TRANSPOSE ||
    transpose > MAX_TRANSPOSE
  ) {
    return { ok: false, error: 'Đổi giọng trang nhạc không hợp lệ.' }
  }
  const melody = data.melody
  if (!isObject(melody) || !Array.isArray(melody.bars)) {
    return { ok: false, error: 'Thiếu giai điệu trang nhạc.' }
  }
  const instrument = isMelodyInstrument(melody.instrument) ? melody.instrument : 'piano'
  const rawBars = melody.bars as unknown[]
  const barTotal = rawBars.length
  const normalBars = barTotal - (pickup > 0 ? 1 : 0)
  if (normalBars < 1 || normalBars > MAX_SCORE_BARS) {
    return { ok: false, error: 'Số ô trang nhạc không hợp lệ.' }
  }
  const capOf = (i: number) => (pickup > 0 && i === 0 ? pickup : cap)
  const parsedMelody = parseNoteBars(rawBars, barTotal, capOf, verses, key)
  if (!parsedMelody.ok) return { ok: false, error: parsedMelody.error }

  const seenTracks = new Set<string>()
  const extraMelodies: MelodyTrack[] = []
  if (data.extraMelodies !== undefined) {
    if (!Array.isArray(data.extraMelodies) || data.extraMelodies.length > MAX_EXTRA_MELODIES) {
      return { ok: false, error: 'Bè phụ trang nhạc không hợp lệ.' }
    }
    for (const raw of data.extraMelodies as unknown[]) {
      if (!isObject(raw)) return { ok: false, error: 'Bè phụ trang nhạc không hợp lệ.' }
      const id = raw.id
      if (
        typeof id !== 'string' ||
        id === '' ||
        id === 'melody' ||
        id.length > 16 ||
        seenTracks.has(id) ||
        !isMelodyInstrument(raw.instrument) ||
        !Array.isArray(raw.bars) ||
        raw.bars.length !== barTotal
      ) {
        return { ok: false, error: 'Bè phụ trang nhạc không hợp lệ.' }
      }
      seenTracks.add(id)
      const pe = parseNoteBars(raw.bars as unknown[], barTotal, capOf, verses, key)
      if (!pe.ok) return { ok: false, error: pe.error }
      extraMelodies.push({ id, instrument: raw.instrument, bars: pe.bars })
    }
  }

  if (!Array.isArray(data.rhythm) || data.rhythm.length > MAX_RHYTHM_ROWS) {
    return { ok: false, error: 'Hàng gõ trang nhạc không hợp lệ.' }
  }
  const rhythm: RhythmRow[] = []
  for (const raw of data.rhythm as unknown[]) {
    if (!isObject(raw)) return { ok: false, error: 'Hàng gõ trang nhạc không hợp lệ.' }
    const id = raw.id
    if (
      typeof id !== 'string' ||
      id === '' ||
      id === 'melody' ||
      id.length > 16 ||
      seenTracks.has(id) ||
      !isPercId(raw.instrument) ||
      !Array.isArray(raw.bars) ||
      raw.bars.length !== barTotal
    ) {
      return { ok: false, error: 'Hàng gõ trang nhạc không hợp lệ.' }
    }
    seenTracks.add(id)
    const rowBars: RhythmHit[][] = []
    for (let i = 0; i < barTotal; i++) {
      const rawBar = (raw.bars as unknown[])[i]
      if (!Array.isArray(rawBar)) return { ok: false, error: 'Hàng gõ trang nhạc không hợp lệ.' }
      const hits: RhythmHit[] = []
      let used = 0
      for (const h of rawBar as unknown[]) {
        if (!isObject(h) || !isScoreDuration(h.d)) {
          return { ok: false, error: 'Nhịp gõ trang nhạc không hợp lệ.' }
        }
        used += h.d
        const hit: RhythmHit = { d: h.d }
        if (h.rest === true) hit.rest = true
        if (h.syllable !== undefined) {
          if (typeof h.syllable !== 'string' || h.syllable.length > MAX_SYLLABLE_LENGTH) {
            return { ok: false, error: 'Nhịp gõ trang nhạc không hợp lệ.' }
          }
          hit.syllable = h.syllable
        }
        hits.push(hit)
      }
      if (used > capOf(i)) return { ok: false, error: 'Ô nhịp trang nhạc quá đầy.' }
      rowBars.push(hits)
    }
    rhythm.push({ id, instrument: raw.instrument, bars: rowBars })
  }

  const vol = isObject(data.volumes) ? data.volumes : {}
  const unit = (v: unknown) => (isNum(v) ? clamp(v, 0, 1) : DEFAULT_VOLUME)
  const rowVols = isObject(vol.rows) ? vol.rows : {}
  const rows: Record<string, number> = {}
  for (const m of extraMelodies) rows[m.id] = unit(rowVols[m.id])
  for (const r of rhythm) rows[r.id] = unit(rowVols[r.id])

  if (typeof data.showLyrics !== 'boolean' || typeof data.showNoteNames !== 'boolean') {
    return { ok: false, error: 'Cài đặt hiển thị trang nhạc không hợp lệ.' }
  }

  const page: MusicBookPage = {
    id: data.id,
    title: data.title.slice(0, MAX_BOOK_TITLE_LENGTH),
    timeSig,
    key,
    bpm: Math.round(bpm),
    pickupTicks: pickup,
    verses,
    melody: { instrument, bars: parsedMelody.bars },
    extraMelodies,
    rhythm,
    transpose,
    volumes: { melody: unit(vol.melody), rows },
    showLyrics: data.showLyrics,
    showNoteNames: data.showNoteNames,
  }
  if (typeof data.tempoWord === 'string' && data.tempoWord !== '') {
    page.tempoWord = data.tempoWord.slice(0, 40)
  }
  if (data.showHandSigns !== undefined) {
    if (typeof data.showHandSigns !== 'boolean') {
      return { ok: false, error: 'Kí hiệu tay không hợp lệ.' }
    }
    page.showHandSigns = data.showHandSigns
  }
  if (data.showPercIcons !== undefined) {
    if (typeof data.showPercIcons !== 'boolean') {
      return { ok: false, error: 'Biểu tượng gõ không hợp lệ.' }
    }
    page.showPercIcons = data.showPercIcons
  }
  if (data.hideMelodyBadge !== undefined) {
    if (typeof data.hideMelodyBadge !== 'boolean') {
      return { ok: false, error: 'Trạng thái nhãn nhạc cụ không hợp lệ.' }
    }
    page.hideMelodyBadge = data.hideMelodyBadge
  }
  if (data.columnGrid !== undefined) {
    if (!isColumnGrid(data.columnGrid)) return { ok: false, error: 'Lưới cột không hợp lệ.' }
    page.columnGrid = data.columnGrid
  }
  if (data.lineBars !== undefined) {
    const lb = parseLineBars(data.lineBars, normalBars)
    if (!lb.ok) return { ok: false, error: lb.error }
    page.lineBars = lb.lineBars
  }
  if (data.lineInstruments !== undefined) {
    const li = parseLineInstruments(data.lineInstruments, MAX_SCORE_BARS)
    if (!li.ok) return { ok: false, error: li.error }
    page.lineInstruments = li.lineInstruments
  }
  return { ok: true, page }
}

function parseMusicPages(
  raw: unknown,
): { ok: true; musicPages: MusicBookPage[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length > MAX_MUSIC_PAGES) {
    return { ok: false, error: 'Danh sách trang nhạc không hợp lệ.' }
  }
  const seen = new Set<string>()
  const out: MusicBookPage[] = []
  for (const item of raw as unknown[]) {
    if (!isObject(item)) return { ok: false, error: 'Trang nhạc không hợp lệ.' }
    const res = parseSingleMusicBookPage(item, seen)
    if (!res.ok) return { ok: false, error: res.error }
    out.push(res.page)
  }
  return { ok: true, musicPages: out }
}

function parseNoteBars(
  rawBars: unknown[],
  barTotal: number,
  capOf: (i: number) => number,
  verses: number,
  key: KeySig,
): { ok: true; bars: ScoreNote[][] } | { ok: false; error: string } {
  if (rawBars.length !== barTotal) return { ok: false, error: 'Số ô nhịp không khớp.' }
  const bars: ScoreNote[][] = []
  for (let i = 0; i < barTotal; i++) {
    const rawBar = rawBars[i]
    if (!Array.isArray(rawBar)) return { ok: false, error: 'Ô nhịp không hợp lệ.' }
    const notes: ScoreNote[] = []
    let used = 0
    for (const raw of rawBar as unknown[]) {
      if (!isObject(raw)) return { ok: false, error: 'Nốt nhạc không hợp lệ.' }
      if (!isScoreDuration(raw.d)) return { ok: false, error: 'Trường độ nốt không hợp lệ.' }
      const p = raw.p
      if (p !== null && !isWrittenPitch(p)) return { ok: false, error: 'Cao độ nốt không hợp lệ.' }
      used += raw.d
      const note: ScoreNote = { p: p as number | null, d: raw.d }
      if (raw.acc !== undefined && p !== null) {
        if (!isAccidentalKind(raw.acc)) {
          return { ok: false, error: 'Dấu hóa không hợp lệ.' }
        }
        note.acc = raw.acc
      }
      if (raw.tie === true) {
        if (p === null) return { ok: false, error: 'Dấu nối không hợp lệ.' }
        note.tie = true
      }
      if (raw.lyric !== undefined && p !== null) {
        const ly = raw.lyric
        if (!Array.isArray(ly) || ly.length > verses) {
          return { ok: false, error: 'Lời bài hát không hợp lệ.' }
        }
        const lyric: (string | null)[] = []
        for (const s of ly as unknown[]) {
          if (s === null) lyric.push(null)
          else if (typeof s === 'string' && s.length <= MAX_SYLLABLE_LENGTH) lyric.push(s)
          else return { ok: false, error: 'Lời bài hát không hợp lệ.' }
        }
        note.lyric = lyric
      }
      notes.push(note)
    }
    if (used > capOf(i)) return { ok: false, error: 'Ô nhịp quá đầy.' }
    bars.push(notes)
  }
  dropBrokenTies(bars, capOf, key)
  return { ok: true, bars }
}

function parseV3ToV5(data: Record<string, unknown>, version: number): ScoreParseResult {
  const { timeSig, key, preset } = data
  if (!isScoreTimeSig(timeSig)) return fail('Nhịp không hợp lệ.')
  if (!isKeySig(key)) return fail('Giọng không hợp lệ.')
  if (!isScorePreset(preset)) return fail('Lớp không hợp lệ.')
  const bpm = data.bpm
  if (!isNum(bpm) || bpm < MIN_SCORE_BPM || bpm > MAX_SCORE_BPM) return fail('Tốc độ không hợp lệ.')
  const cap = barCapacity(timeSig)
  const pickup = data.pickupTicks
  if (typeof pickup !== 'number' || !Number.isInteger(pickup) || pickup < 0 || pickup >= cap) {
    return fail('Ô nhịp lấy đà không hợp lệ.')
  }
  const verses = data.verses
  if (verses !== 1 && verses !== 2 && verses !== 3) return fail('Số lời không hợp lệ.')
  const transpose = data.transpose
  if (
    typeof transpose !== 'number' ||
    !Number.isInteger(transpose) ||
    transpose < MIN_TRANSPOSE ||
    transpose > MAX_TRANSPOSE
  ) {
    return fail('Độ cao không hợp lệ.')
  }
  const melody = data.melody
  if (!isObject(melody) || !Array.isArray(melody.bars)) return fail('Thiếu giai điệu.')
  const instrument = isMelodyInstrument(melody.instrument) ? melody.instrument : 'piano'
  const rawBars = melody.bars as unknown[]
  const barTotal = rawBars.length
  const normalBars = barTotal - (pickup > 0 ? 1 : 0)
  if (normalBars < 1 || normalBars > MAX_SCORE_BARS) return fail('Số ô nhịp không hợp lệ.')
  const capOf = (i: number) => (pickup > 0 && i === 0 ? pickup : cap)

  const parsedMelody = parseNoteBars(rawBars, barTotal, capOf, verses, key)
  if (!parsedMelody.ok) return fail(parsedMelody.error)
  const bars = parsedMelody.bars

  const seen = new Set<string>()
  const extraMelodies: MelodyTrack[] = []
  if (data.extraMelodies !== undefined) {
    if (!Array.isArray(data.extraMelodies) || data.extraMelodies.length > MAX_EXTRA_MELODIES) {
      return fail('Bè giai điệu phụ không hợp lệ.')
    }
    for (const raw of data.extraMelodies as unknown[]) {
      if (!isObject(raw)) return fail('Bè giai điệu phụ không hợp lệ.')
      const id = raw.id
      if (
        typeof id !== 'string' ||
        id === '' ||
        id === 'melody' ||
        id.length > 16 ||
        seen.has(id)
      ) {
        return fail('Bè giai điệu phụ không hợp lệ.')
      }
      seen.add(id)
      if (!isMelodyInstrument(raw.instrument)) return fail('Nhạc cụ giai điệu không hợp lệ.')
      if (!Array.isArray(raw.bars) || raw.bars.length !== barTotal) {
        return fail('Bè giai điệu phụ phải có cùng số ô nhịp với giai điệu chính.')
      }
      const parsedExtra = parseNoteBars(raw.bars as unknown[], barTotal, capOf, verses, key)
      if (!parsedExtra.ok) return fail(parsedExtra.error)
      extraMelodies.push({ id, instrument: raw.instrument, bars: parsedExtra.bars })
    }
  }

  const rawRows = data.rhythm
  if (!Array.isArray(rawRows) || rawRows.length > MAX_RHYTHM_ROWS)
    return fail('Hàng tiết tấu không hợp lệ.')
  const rhythm: RhythmRow[] = []
  for (const raw of rawRows as unknown[]) {
    if (!isObject(raw)) return fail('Hàng tiết tấu không hợp lệ.')
    const id = raw.id
    if (typeof id !== 'string' || id === '' || id === 'melody' || id.length > 16 || seen.has(id)) {
      return fail('Hàng tiết tấu không hợp lệ.')
    }
    seen.add(id)
    if (!isPercId(raw.instrument)) return fail('Nhạc cụ gõ không hợp lệ.')
    if (!Array.isArray(raw.bars) || raw.bars.length !== barTotal) {
      return fail('Hàng tiết tấu phải có cùng số ô nhịp với giai điệu.')
    }
    const rowBars: RhythmHit[][] = []
    for (let i = 0; i < barTotal; i++) {
      const rawBar = (raw.bars as unknown[])[i]
      if (!Array.isArray(rawBar)) return fail('Hàng tiết tấu không hợp lệ.')
      const hits: RhythmHit[] = []
      let used = 0
      for (const h of rawBar as unknown[]) {
        if (!isObject(h) || !isScoreDuration(h.d)) return fail('Nhịp gõ không hợp lệ.')
        used += h.d
        const hit: RhythmHit = { d: h.d }
        if (h.rest === true) hit.rest = true
        if (h.syllable !== undefined) {
          if (typeof h.syllable !== 'string' || h.syllable.length > MAX_SYLLABLE_LENGTH) {
            return fail('Nhịp gõ không hợp lệ.')
          }
          hit.syllable = h.syllable
        }
        hits.push(hit)
      }
      if (used > capOf(i)) return fail('Ô nhịp quá đầy.')
      rowBars.push(hits)
    }
    rhythm.push({ id, instrument: raw.instrument, bars: rowBars })
  }

  const vol = isObject(data.volumes) ? data.volumes : {}
  const unit = (v: unknown) => (isNum(v) ? clamp(v, 0, 1) : DEFAULT_VOLUME)
  const rowVols = isObject(vol.rows) ? vol.rows : {}
  const rows: Record<string, number> = {}
  for (const m of extraMelodies) rows[m.id] = unit(rowVols[m.id])
  for (const r of rhythm) rows[r.id] = unit(rowVols[r.id])

  let showLyrics: boolean
  let showNoteNames: boolean
  let decor: ScoreDecor
  if (version === 3) {
    showLyrics = hasNonSolfegeLyric(bars)
    showNoteNames = true
    decor = defaultScoreDecor()
  } else {
    if (data.showLyrics === undefined) showLyrics = false
    else if (typeof data.showLyrics === 'boolean') showLyrics = data.showLyrics
    else return fail('Hiển thị lời không hợp lệ.')

    if (data.showNoteNames === undefined) showNoteNames = true
    else if (typeof data.showNoteNames === 'boolean') showNoteNames = data.showNoteNames
    else return fail('Hiển thị tên nốt không hợp lệ.')

    if (data.decor === undefined) decor = defaultScoreDecor()
    else {
      const d = parseDecor(data.decor)
      if (!d.ok) return fail(d.error)
      decor = d.decor
    }
  }

  let columnGrid: ColumnGrid | undefined
  let bookPages: BookPage[] = []
  if (version >= 5) {
    if (data.columnGrid !== undefined) {
      if (!isColumnGrid(data.columnGrid)) return fail('Lưới cột không hợp lệ.')
      columnGrid = data.columnGrid
    }
    if (data.bookPages !== undefined) {
      const bp = parseBookPages(data.bookPages)
      if (!bp.ok) return fail(bp.error)
      bookPages = bp.bookPages
    }
  }

  let showHandSigns: boolean | undefined
  let showPercIcons: boolean | undefined
  let hideMelodyBadge: boolean | undefined
  let lineBars: number[] | undefined
  let lineInstruments: (MelodyInstrument | null)[] | undefined
  let musicPages: MusicBookPage[] | undefined
  let activeMusicPageId: string | undefined
  if (version >= 6) {
    if (data.showHandSigns !== undefined) {
      if (typeof data.showHandSigns !== 'boolean') return fail('Kí hiệu tay không hợp lệ.')
      showHandSigns = data.showHandSigns
    }
    if (data.showPercIcons !== undefined) {
      if (typeof data.showPercIcons !== 'boolean') return fail('Biểu tượng gõ không hợp lệ.')
      showPercIcons = data.showPercIcons
    }
    if (data.hideMelodyBadge !== undefined) {
      if (typeof data.hideMelodyBadge !== 'boolean') {
        return fail('Trạng thái nhãn nhạc cụ không hợp lệ.')
      }
      hideMelodyBadge = data.hideMelodyBadge
    }
    if (data.lineBars !== undefined) {
      const lb = parseLineBars(data.lineBars, normalBars)
      if (!lb.ok) return fail(lb.error)
      lineBars = lb.lineBars
    }
    if (data.lineInstruments !== undefined) {
      const li = parseLineInstruments(data.lineInstruments, MAX_SCORE_BARS)
      if (!li.ok) return fail(li.error)
      lineInstruments = li.lineInstruments
    }
    if (data.musicPages !== undefined) {
      const mp = parseMusicPages(data.musicPages)
      if (!mp.ok) return fail(mp.error)
      // Ensure music page ids don't collide with art bookPages ids
      for (const mPage of mp.musicPages) {
        if (bookPages.some((ap) => ap.id === mPage.id)) {
          return fail('Trùng mã trang trong vở.')
        }
      }
      if (mp.musicPages.length > 0) {
        musicPages = mp.musicPages
      }
    }
    if (data.activeMusicPageId !== undefined) {
      if (!isDecorId(data.activeMusicPageId)) return fail('Mã trang nhạc hiện tại không hợp lệ.')
      if (musicPages && !musicPages.some((p) => p.id === data.activeMusicPageId)) {
        return fail('Trang nhạc hiện tại không tồn tại trong vở.')
      }
      if (musicPages) activeMusicPageId = data.activeMusicPageId
    }
  }

  const title = data.title
  const score: Score = {
    version: SCORE_FORMAT_VERSION,
    title: typeof title === 'string' ? title.slice(0, MAX_TITLE_LENGTH) : DEFAULT_SCORE_TITLE,
    preset,
    timeSig,
    key,
    bpm: Math.round(bpm),
    pickupTicks: pickup,
    verses,
    melody: { instrument, bars },
    extraMelodies,
    rhythm,
    transpose,
    volumes: { melody: unit(vol.melody), rows },
    showLyrics,
    showNoteNames,
    decor,
    bookPages,
  }
  if (columnGrid !== undefined) score.columnGrid = columnGrid
  if (showHandSigns !== undefined) score.showHandSigns = showHandSigns
  if (showPercIcons !== undefined) score.showPercIcons = showPercIcons
  if (hideMelodyBadge !== undefined) score.hideMelodyBadge = hideMelodyBadge
  if (lineBars !== undefined) score.lineBars = lineBars
  if (lineInstruments !== undefined) score.lineInstruments = lineInstruments
  if (musicPages !== undefined) score.musicPages = musicPages
  if (activeMusicPageId !== undefined) score.activeMusicPageId = activeMusicPageId
  if (typeof data.tempoWord === 'string' && data.tempoWord !== '') {
    score.tempoWord = data.tempoWord.slice(0, 40)
  }
  return { ok: true, score }
}

function keyAccidentalOffset(key: KeySig, midi: number): -1 | 0 | 1 {
  const pc = ((midi % 12) + 12) % 12
  if (key === 'F') return pc === 11 ? -1 : 0
  if (key === 'G') return pc === 5 ? 1 : 0
  if (key === 'D') return pc === 5 || pc === 0 ? 1 : 0
  return 0
}

function soundingPitchInKey(n: ScoreNote, key: KeySig): number | null {
  if (n.p === null) return null
  const acc =
    n.acc === 'sharp'
      ? 1
      : n.acc === 'flat'
        ? -1
        : n.acc === 'natural'
          ? 0
          : keyAccidentalOffset(key, n.p)
  return n.p + acc
}

/**
 * A tie only joins a note to the note at the very next tick with the same sounding pitch in `key`:
 * the next note of the bar, or the first note of the next bar when this bar is full. Any other tie
 * is dropped.
 */
function dropBrokenTies(bars: ScoreNote[][], capOf: (i: number) => number, key: KeySig): void {
  bars.forEach((bar, b) => {
    bar.forEach((n, i) => {
      if (!n.tie) return
      let next: ScoreNote | undefined = bar[i + 1]
      if (!next && i === bar.length - 1 && bar.reduce((t, x) => t + x.d, 0) === capOf(b)) {
        next = bars[b + 1]?.[0]
      }
      const curSound = soundingPitchInKey(n, key)
      const nextSound = next ? soundingPitchInKey(next, key) : null
      if (!next || curSound === null || nextSound !== curSound) delete n.tie
    })
  })
}

/** Wrap a score for writing to disk. */
export function toStoredScore(score: Score): StoredScore {
  return { kind: FORMAT_KIND, ...score }
}
