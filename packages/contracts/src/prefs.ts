/** Per-device preferences and session view settings (not part of a notebook page). */

export const INSTRUMENT_IDS = ['piano', 'musicbox', 'xylophone', 'flute'] as const
export type InstrumentId = (typeof INSTRUMENT_IDS)[number]

export type Octaves = 1 | 1.5 | 2 | 3

export interface Prefs {
  instrument: InstrumentId
  volume: number
  metroVolume: number
  /** How many octaves the piano shows at once. 0 = automatic from screen width. */
  octaves: 0 | Octaves
  sustain: boolean
  showName: boolean
  /** Staff zoom factor (1 = fit). */
  staffZoom: number
  highContrast: boolean
  /** Piano dock open. */
  dockOpen: boolean
  countIn: boolean
  /** Classroom tool: a soft click on every beat while playing. */
  metronome: boolean
  /** Measure the child chose as the starting point / range end (null = none). */
  fromMeasure: number | null
  toMeasure: number | null
}

export const PREFS_KEY = 'vo-nhac-sang-tao:prefs:v1'

export const DEFAULT_PREFS: Prefs = {
  instrument: 'piano',
  volume: 0.9,
  metroVolume: 0.7,
  octaves: 0,
  sustain: false,
  showName: false,
  staffZoom: 1,
  highContrast: false,
  dockOpen: true,
  countIn: false,
  metronome: false,
  fromMeasure: null,
  toMeasure: null,
}

/** Session-only fields are not saved. */
export const SESSION_PREF_KEYS: readonly (keyof Prefs)[] = ['fromMeasure', 'toMeasure', 'sustain']

const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)

/** Keep only well-formed values from storage; anything else falls back to the default. */
export function sanitizePrefs(raw: unknown): Prefs {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_PREFS
  return {
    instrument: (INSTRUMENT_IDS as readonly string[]).includes(o.instrument as string)
      ? (o.instrument as InstrumentId)
      : d.instrument,
    volume: num(o.volume, 0, 1, d.volume),
    metroVolume: num(o.metroVolume, 0, 1, d.metroVolume),
    octaves: [0, 1, 1.5, 2, 3].includes(o.octaves as number)
      ? (o.octaves as Prefs['octaves'])
      : d.octaves,
    sustain: false,
    showName: bool(o.showName, d.showName),
    staffZoom: num(o.staffZoom, 0.7, 1.6, d.staffZoom),
    highContrast: bool(o.highContrast, d.highContrast),
    dockOpen: bool(o.dockOpen, d.dockOpen),
    countIn: bool(o.countIn, d.countIn),
    metronome: bool(o.metronome, d.metronome),
    fromMeasure: null,
    toMeasure: null,
  }
}
