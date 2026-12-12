import {
  barCapacity,
  DEFAULT_SCORE_BPM,
  DEFAULT_VOLUME,
  type KeySig,
  type PercId,
  type Score,
  type ScorePreset,
  type ScoreTimeSig,
} from '@vonhac/contracts'

/** What a class level may use while editing (parsing never enforces this). Values are sixteenths. */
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

export const PRESETS: Record<ScorePreset, PresetConfig> = {
  // quarter, eighth, half; quarter rest.
  lop1: {
    id: 'lop1',
    name: 'Lớp 1',
    timeSigs: ['2/4'],
    noteValues: [2, 4, 8],
    restValues: [4],
    ties: false,
    defaultRows: ['trong'],
  },
  // + 3/4, dotted half, eighth rest (and half rest).
  lop2: {
    id: 'lop2',
    name: 'Lớp 2',
    timeSigs: ['2/4', '3/4'],
    noteValues: [2, 4, 8, 12],
    restValues: [2, 4, 8],
    ties: false,
    defaultRows: ['trong'],
  },
  // + 4/4, dotted quarter, sixteenth, dotted eighth, whole note, ties.
  lop3: {
    id: 'lop3',
    name: 'Lớp 3',
    timeSigs: ['2/4', '3/4', '4/4'],
    noteValues: [1, 2, 3, 4, 6, 8, 12, 16],
    restValues: [1, 2, 4, 6, 8, 12, 16],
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
}

const ROW_PALETTE: readonly PercId[] = ['trong', 'thanh-phach', 'song-loan']

/** A blank score for a class level: its first time signature, C major, 8 bars, default rhythm row(s). */
export function newScoreFromPreset(preset: ScorePreset, opts: NewScoreOptions = {}): Score {
  const cfg = PRESETS[preset]
  const timeSig = opts.timeSig && cfg.timeSigs.includes(opts.timeSig) ? opts.timeSig : '2/4'
  const bars = Math.max(1, Math.min(32, opts.bars ?? 8))
  const want = Math.max(0, Math.min(3, opts.rhythmRows ?? cfg.defaultRows.length))
  const rhythm = Array.from({ length: want }, (_, i) => ({
    id: `r${i + 1}`,
    instrument: (cfg.defaultRows[i] ?? ROW_PALETTE[i % ROW_PALETTE.length]) as PercId,
    bars: Array.from({ length: bars }, () => []),
  }))
  const rows: Record<string, number> = {}
  for (const r of rhythm) rows[r.id] = DEFAULT_VOLUME
  return {
    version: 3,
    title: opts.title ?? 'Bài hát mới',
    preset,
    timeSig,
    key: opts.key ?? 'C',
    bpm: opts.bpm ?? DEFAULT_SCORE_BPM,
    pickupTicks: 0,
    verses: opts.verses ?? 1,
    melody: { instrument: 'piano', bars: Array.from({ length: bars }, () => []) },
    rhythm,
    transpose: 0,
    volumes: { melody: DEFAULT_VOLUME, rows },
  }
}

export { barCapacity }
