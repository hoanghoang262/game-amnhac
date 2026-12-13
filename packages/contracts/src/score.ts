import { FORMAT_KIND, MAX_TITLE_LENGTH, type ParsedStoredPage, parseStoredPage } from './page'

/**
 * Score: stored format v4 of the creative music studio (see docs/contracts/score.md).
 * Ticks are SIXTEENTH notes (quarter = 4). v1/v2 notebook pages and v3 scores are migrated by
 * `parseStoredScore`.
 * The old `TimeSig` ('2/4' | '3/4') of the notebook keeps its name; the score one is `ScoreTimeSig`.
 */
export const SCORE_FORMAT_VERSION = 4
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
  | 'vo-tay'
  | 'giam-chan'
export const PERC_IDS: readonly PercId[] = [
  'trong',
  'thanh-phach',
  'song-loan',
  'triangle',
  'tambourine',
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

export interface ScoreNote {
  /** Written MIDI pitch (a natural, 57..79); the key is applied at playback. null = rest. */
  p: number | null
  /** Duration in sixteenths. */
  d: number
  /** Tied to the next note (same pitch). */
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
export interface Score {
  version: 4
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
  /** Sheet theme, background watercolour brush strokes, and decorative stickers. */
  decor: ScoreDecor
}
/** What is written to disk / localStorage: a Score plus the shared file kind. */
export type StoredScore = Score & { kind: typeof FORMAT_KIND }

export const MAX_SCORE_BARS = 32
export const MAX_EXTRA_MELODIES = 2
export const MAX_RHYTHM_ROWS = 3
export const MAX_VERSES = 3
export const MIN_PITCH = 57
export const MAX_PITCH = 79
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
/** A writable pitch: a natural note (white key) in A3..G5. */
export function isWrittenPitch(v: unknown): v is number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < MIN_PITCH || v > MAX_PITCH) return false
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
 * Structural validation of unknown data (storage or an imported file) into a v4 Score. Accepts v4
 * and migrates v1/v2 notebook pages and v3 scores. Never throws.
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
  return parseV3OrV4(data, version)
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

function parseNoteBars(
  rawBars: unknown[],
  barTotal: number,
  capOf: (i: number) => number,
  verses: number,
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
      if (raw.tie === true) {
        if (p === null) return { ok: false, error: 'Dấu nối không hợp lệ.' }
        note.tie = true
      }
      if (raw.lyric !== undefined) {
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
  dropBrokenTies(bars, capOf)
  return { ok: true, bars }
}

function parseV3OrV4(data: Record<string, unknown>, version: number): ScoreParseResult {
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

  const parsedMelody = parseNoteBars(rawBars, barTotal, capOf, verses)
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
      const parsedExtra = parseNoteBars(raw.bars as unknown[], barTotal, capOf, verses)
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
  }
  if (typeof data.tempoWord === 'string' && data.tempoWord !== '') {
    score.tempoWord = data.tempoWord.slice(0, 40)
  }
  return { ok: true, score }
}

/**
 * A tie only joins a note to the note at the very next tick with the same pitch: the next note of
 * the bar, or the first note of the next bar when this bar is full. Any other tie is dropped.
 */
function dropBrokenTies(bars: ScoreNote[][], capOf: (i: number) => number): void {
  bars.forEach((bar, b) => {
    bar.forEach((n, i) => {
      if (!n.tie) return
      let next: ScoreNote | undefined = bar[i + 1]
      if (!next && i === bar.length - 1 && bar.reduce((t, x) => t + x.d, 0) === capOf(b)) {
        next = bars[b + 1]?.[0]
      }
      if (!next || next.p !== n.p) delete n.tie
    })
  })
}

/** Wrap a score for writing to disk. */
export function toStoredScore(score: Score): StoredScore {
  return { kind: FORMAT_KIND, ...score }
}
