import type { LevelId } from '@vonhac/contracts'
import { MIDI_C4, MIDI_C5, naturalsInRange } from './pitch'
import { TICKS, type Ticks, type TimeSig } from './timesig'

export { isLevelId, LEVEL_IDS, type LevelId } from '@vonhac/contracts'

export type PaletteItem =
  | { kind: 'bead'; midi: number; label: string }
  /** `label` is the full name (aria/tooltip); `short` fits on one line in the palette. */
  | { kind: 'note'; ticks: Ticks; label: string; short: string }
  | { kind: 'rest'; ticks: Ticks; label: string; short: string }

export interface LevelConfig {
  id: LevelId
  name: string
  title: string
  /** Lớp 1 has no staff: a bead row. */
  staff: boolean
  timeSigs: readonly TimeSig[]
  defaultTimeSig: TimeSig
  defaultMeasures: number
  maxMeasures: number
  /** Lớp 1 has a fixed row of measures; Lớp 2/3 can add measures up to maxMeasures. */
  fixedMeasures: boolean
  range: { min: number; max: number }
  palette: readonly PaletteItem[]
  /** Quarter-note slots per measure for the bead row (Lớp 1) are derived from the time signature. */
}

const BEADS: PaletteItem[] = [
  { kind: 'bead', midi: 60, label: 'Đô' },
  { kind: 'bead', midi: 62, label: 'Rê' },
  { kind: 'bead', midi: 64, label: 'Mi' },
  { kind: 'bead', midi: 65, label: 'Pha' },
  { kind: 'bead', midi: 67, label: 'Son' },
  { kind: 'bead', midi: 69, label: 'La' },
  { kind: 'bead', midi: 71, label: 'Si' },
  { kind: 'bead', midi: 72, label: 'Đô cao' },
]

const QUARTER: PaletteItem = { kind: 'note', ticks: TICKS.quarter, label: 'Nốt đen', short: 'Đen' }
const HALF: PaletteItem = { kind: 'note', ticks: TICKS.half, label: 'Nốt trắng', short: 'Trắng' }
const EIGHTH: PaletteItem = {
  kind: 'note',
  ticks: TICKS.eighth,
  label: 'Nốt móc đơn',
  short: 'Móc đơn',
}
const QUARTER_REST: PaletteItem = {
  kind: 'rest',
  ticks: TICKS.quarter,
  label: 'Dấu lặng đen',
  short: 'Lặng đen',
}

export const LEVELS: Record<LevelId, LevelConfig> = {
  1: {
    id: 1,
    name: 'Lớp 1',
    title: 'Chuỗi hạt nhạc',
    staff: false,
    timeSigs: ['2/4'],
    defaultTimeSig: '2/4',
    defaultMeasures: 8,
    maxMeasures: 8,
    fixedMeasures: true,
    range: { min: MIDI_C4, max: MIDI_C5 },
    palette: BEADS,
  },
  2: {
    id: 2,
    name: 'Lớp 2',
    title: 'Khuông nhạc',
    staff: true,
    timeSigs: ['2/4'],
    defaultTimeSig: '2/4',
    defaultMeasures: 4,
    maxMeasures: 8,
    fixedMeasures: false,
    range: { min: MIDI_C4, max: MIDI_C5 },
    palette: [QUARTER, HALF, QUARTER_REST],
  },
  3: {
    id: 3,
    name: 'Lớp 3',
    title: 'Nhạc sĩ nhí',
    staff: true,
    timeSigs: ['2/4', '3/4'],
    defaultTimeSig: '2/4',
    defaultMeasures: 4,
    maxMeasures: 8,
    fixedMeasures: false,
    range: { min: MIDI_C4, max: 79 /* G5 */ },
    palette: [EIGHTH, QUARTER, HALF, QUARTER_REST],
  },
}

/** Natural (white-key) pitches a child may write at this level. */
export function writablePitches(level: LevelId): number[] {
  const { min, max } = LEVELS[level].range
  return naturalsInRange(min, max)
}

/** Whether a pitch can be written in the notebook at this level (natural and in range). */
export function canWrite(level: LevelId, midi: number): boolean {
  const { min, max } = LEVELS[level].range
  return midi >= min && midi <= max && naturalsInRange(midi, midi).length === 1
}

/** Durations the level's palette offers for a note (or a rest). Lớp 1 beads are quarter notes. */
export function allowedTicks(level: LevelId, rest: boolean): Ticks[] {
  const out = new Set<Ticks>()
  for (const p of LEVELS[level].palette) {
    if (p.kind === 'bead') out.add(TICKS.quarter)
    else if (rest === (p.kind === 'rest')) out.add(p.ticks)
  }
  return [...out]
}

/** Bead-row slots (quarter notes) per measure; only meaningful for Lớp 1. */
export function slotsPerMeasure(sig: TimeSig): number {
  return sig === '2/4' ? 2 : 3
}
