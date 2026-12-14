import {
  barCapacity,
  type ColumnGrid,
  DEFAULT_SCORE_BPM,
  DEFAULT_VOLUME,
  type DecorTheme,
  defaultScoreDecor,
  type KeySig,
  type PercId,
  SCORE_DURATIONS,
  SCORE_FORMAT_VERSION,
  SCORE_TIME_SIGS,
  type Score,
  type ScorePreset,
  type ScoreTimeSig,
} from '@vonhac/contracts'

/** Creative tool configuration. All grades 1-5 have full creative tools unlocked (no grade locks). */
export interface PresetConfig {
  id: ScorePreset
  name: string
  timeSigs: readonly ScoreTimeSig[]
  noteValues: readonly number[]
  restValues: readonly number[]
  ties: boolean
  /** Default percussion rows of a new score. */
  defaultRows: readonly PercId[]
}

export const ALL_TIME_SIGS: readonly ScoreTimeSig[] = SCORE_TIME_SIGS
export const ALL_NOTE_VALUES: readonly number[] = SCORE_DURATIONS
export const ALL_REST_VALUES: readonly number[] = SCORE_DURATIONS

export const PRESETS: Record<ScorePreset, PresetConfig> = {
  lop1: {
    id: 'lop1',
    name: 'Lớp 1',
    timeSigs: ALL_TIME_SIGS,
    noteValues: ALL_NOTE_VALUES,
    restValues: ALL_REST_VALUES,
    ties: true,
    defaultRows: ['trong'],
  },
  lop2: {
    id: 'lop2',
    name: 'Lớp 2',
    timeSigs: ALL_TIME_SIGS,
    noteValues: ALL_NOTE_VALUES,
    restValues: ALL_REST_VALUES,
    ties: true,
    defaultRows: ['trong'],
  },
  lop3: {
    id: 'lop3',
    name: 'Lớp 3',
    timeSigs: ALL_TIME_SIGS,
    noteValues: ALL_NOTE_VALUES,
    restValues: ALL_REST_VALUES,
    ties: true,
    defaultRows: ['trong'],
  },
}

export function isValueAllowed(preset: ScorePreset, d: number, rest: boolean): boolean {
  const p = PRESETS[preset]
  return (rest ? p.restValues : p.noteValues).includes(d)
}

export interface NewScoreOptions {
  title?: string
  timeSig?: ScoreTimeSig
  key?: KeySig
  bars?: number
  bpm?: number
  verses?: 1 | 2 | 3
  /** Number of default rhythm rows (0..3); default: the preset's. */
  rhythmRows?: number
  /** Show lyric lanes below the staff (default false for blank scores). */
  showLyrics?: boolean
  /** Show Vietnamese solfège names on noteheads (default true). */
  showNoteNames?: boolean
  /** Sheet watercolour background theme (default 'meadow'). */
  decorTheme?: DecorTheme
  /** Optional master column grid density (3 or 4 normal bars per line). */
  columnGrid?: ColumnGrid
}

const ROW_PALETTE: readonly PercId[] = ['trong', 'thanh-phach', 'song-loan']

/** A blank v5 score with all grades 1-5 creative tools unlocked. */
export function newScoreFromPreset(
  preset: ScorePreset = 'lop1',
  opts: NewScoreOptions = {},
): Score {
  const cfg = PRESETS[preset]
  const timeSig = opts.timeSig ?? '2/4'
  const bars = Math.max(1, Math.min(32, opts.bars ?? 8))
  const want = Math.max(0, Math.min(3, opts.rhythmRows ?? cfg.defaultRows.length))
  const rhythm = Array.from({ length: want }, (_, i) => ({
    id: `r${i + 1}`,
    instrument: (cfg.defaultRows[i] ?? ROW_PALETTE[i % ROW_PALETTE.length]) as PercId,
    bars: Array.from({ length: bars }, () => []),
  }))
  const rows: Record<string, number> = {}
  for (const r of rhythm) rows[r.id] = DEFAULT_VOLUME
  const score: Score = {
    version: SCORE_FORMAT_VERSION,
    title: opts.title ?? 'Bài hát mới',
    preset,
    timeSig,
    key: opts.key ?? 'C',
    bpm: opts.bpm ?? DEFAULT_SCORE_BPM,
    pickupTicks: 0,
    verses: opts.verses ?? 1,
    melody: { instrument: 'piano', bars: Array.from({ length: bars }, () => []) },
    extraMelodies: [],
    rhythm,
    transpose: 0,
    volumes: { melody: DEFAULT_VOLUME, rows },
    showLyrics: opts.showLyrics ?? false,
    showNoteNames: opts.showNoteNames ?? true,
    decor: defaultScoreDecor(opts.decorTheme),
    bookPages: [],
  }
  if (opts.columnGrid !== undefined) score.columnGrid = opts.columnGrid
  return score
}

/** Create a blank creative studio score (full tools unlocked, no grade locks). */
export function newCreativeScore(opts: NewScoreOptions = {}): Score {
  return newScoreFromPreset('lop1', opts)
}

export { barCapacity }
