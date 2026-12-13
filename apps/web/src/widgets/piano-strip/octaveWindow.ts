import { noteName, noteNameWithOctave, type PianoKey, pianoKeys, pitchClass } from '@vonhac/core'

export type OctaveZoom = 1 | 2 | 3
export type LabelDisplayMode = 'solfege' | 'letter' | 'none'

export const MIN_OCTAVE = 3
export const MAX_OCTAVE = 6

const ALL_KEYS: readonly PianoKey[] = pianoKeys()

export interface WindowKey extends PianoKey {
  /** White-key index relative to the current window (0 .. whiteCount - 1). */
  localWhiteIndex: number
}

export interface OctaveWindow {
  zoom: OctaveZoom
  startOctave: number
  endOctave: number
  minMidi: number
  maxMidi: number
  whiteCount: number
  keys: WindowKey[]
  whites: WindowKey[]
  blacks: WindowKey[]
  midiOrder: number[]
  canShiftLeft: boolean
  canShiftRight: boolean
  rangeLabel: string
}

/** Clamp starting octave so [startOctave .. startOctave + zoom] stays within C3..C6. */
export function clampStartOctave(zoom: OctaveZoom, startOctave: number): number {
  const maxStart = MAX_OCTAVE - zoom
  return Math.max(MIN_OCTAVE, Math.min(maxStart, Math.round(startOctave)))
}

/** Default starting octave for each zoom level (2 octaves -> C4..C6, 15 white keys). */
export function defaultStartOctave(zoom: OctaveZoom): number {
  return zoom === 3 ? MIN_OCTAVE : 4
}

/** Shift the window start octave by delta (-1 or +1), clamped to valid bounds. */
export function shiftOctaveWindow(zoom: OctaveZoom, startOctave: number, delta: -1 | 1): number {
  return clampStartOctave(zoom, startOctave + delta)
}

/** Slice the 37-key C3..C6 keyboard to the requested octave window with local white-key indices. */
export function sliceOctaveWindow(zoom: OctaveZoom, startOctave: number): OctaveWindow {
  const start = clampStartOctave(zoom, startOctave)
  const end = start + zoom
  const minMidi = (start + 1) * 12
  const maxMidi = (end + 1) * 12

  const keys: WindowKey[] = []
  const whites: WindowKey[] = []
  const blacks: WindowKey[] = []
  let localWhite = -1

  for (const k of ALL_KEYS) {
    if (k.midi < minMidi || k.midi > maxMidi) continue
    if (!k.black) localWhite += 1
    const wk: WindowKey = { ...k, localWhiteIndex: localWhite }
    keys.push(wk)
    if (wk.black) blacks.push(wk)
    else whites.push(wk)
  }

  return {
    zoom,
    startOctave: start,
    endOctave: end,
    minMidi,
    maxMidi,
    whiteCount: whites.length,
    keys,
    whites,
    blacks,
    midiOrder: keys.map((k) => k.midi),
    canShiftLeft: start > MIN_OCTAVE,
    canShiftRight: end < MAX_OCTAVE,
    rangeLabel: `${noteNameWithOctave(minMidi, 'solfege')} – ${noteNameWithOctave(maxMidi, 'solfege')}`,
  }
}

export function nextLabelMode(mode: LabelDisplayMode): LabelDisplayMode {
  if (mode === 'solfege') return 'letter'
  if (mode === 'letter') return 'none'
  return 'solfege'
}

export function labelModeButtonText(mode: LabelDisplayMode): string {
  if (mode === 'solfege') return 'Đô Rê Mi'
  if (mode === 'letter') return 'C D E'
  return 'Ẩn tên'
}

export function formatKeyLabel(midi: number, mode: LabelDisplayMode): string {
  if (mode === 'none') return ''
  if (mode === 'letter') {
    return pitchClass(midi) === 0 ? noteNameWithOctave(midi, 'letter') : noteName(midi, 'letter')
  }
  return noteName(midi, 'solfege')
}
