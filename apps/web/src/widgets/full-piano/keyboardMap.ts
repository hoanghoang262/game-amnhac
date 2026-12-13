import {
  isBlackKey,
  keyToMidi,
  ledgerSteps,
  midiToStep,
  noteColor,
  noteInk,
  noteName,
  noteNameWithOctave,
  OCTAVE_DOWN_CODE,
  OCTAVE_UP_CODE,
  type PianoKey,
  pianoKeys,
  pitchClass,
  stemUp,
} from '@vonhac/core'

export type FullOctaveZoom = 1 | 2 | 3
export type FullLabelMode = 'solfege' | 'letter'

export const FULL_MIN_OCTAVE = 3
export const FULL_MAX_OCTAVE = 6

const ALL_KEYS: readonly PianoKey[] = pianoKeys()

/** Semitone offset -> physical keycap label for computer-keyboard playing. */
const OFFSET_TO_CAP: Record<number, string> = {
  0: 'A',
  1: 'W',
  2: 'S',
  3: 'E',
  4: 'D',
  5: 'F',
  6: 'T',
  7: 'G',
  8: 'Y',
  9: 'H',
  10: 'U',
  11: 'J',
  12: 'K',
  13: 'O',
  14: 'L',
  15: 'P',
  16: ';',
  17: "'",
}

export interface FullWindowKey extends PianoKey {
  localWhiteIndex: number
}

export interface FullOctaveWindow {
  zoom: FullOctaveZoom
  startOctave: number
  endOctave: number
  minMidi: number
  maxMidi: number
  whiteCount: number
  keys: FullWindowKey[]
  whites: FullWindowKey[]
  blacks: FullWindowKey[]
  canShiftLeft: boolean
  canShiftRight: boolean
  rangeLabel: string
}

export interface StaffNoteVisual {
  midi: number
  step: number
  accidental: boolean
  ledgers: number[]
  stemUp: boolean
  color: string
  ink: string
  solfege: string
  letter: string
}

export function clampFullStartOctave(zoom: FullOctaveZoom, startOctave: number): number {
  const maxStart = FULL_MAX_OCTAVE - zoom
  return Math.max(FULL_MIN_OCTAVE, Math.min(maxStart, Math.round(startOctave)))
}

export function defaultFullStartOctave(zoom: FullOctaveZoom): number {
  return zoom === 3 ? FULL_MIN_OCTAVE : 4
}

export function shiftFullStartOctave(
  zoom: FullOctaveZoom,
  startOctave: number,
  delta: -1 | 1,
): number {
  return clampFullStartOctave(zoom, startOctave + delta)
}

export function sliceFullOctaveWindow(zoom: FullOctaveZoom, startOctave: number): FullOctaveWindow {
  const start = clampFullStartOctave(zoom, startOctave)
  const end = start + zoom
  const minMidi = (start + 1) * 12
  const maxMidi = (end + 1) * 12

  const keys: FullWindowKey[] = []
  const whites: FullWindowKey[] = []
  const blacks: FullWindowKey[] = []
  let localWhite = -1

  for (const k of ALL_KEYS) {
    if (k.midi < minMidi || k.midi > maxMidi) continue
    if (!k.black) localWhite += 1
    const wk: FullWindowKey = { ...k, localWhiteIndex: localWhite }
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
    canShiftLeft: start > FULL_MIN_OCTAVE,
    canShiftRight: end < FULL_MAX_OCTAVE,
    rangeLabel: `${noteNameWithOctave(minMidi, 'solfege')} – ${noteNameWithOctave(maxMidi, 'solfege')}`,
  }
}

/** Map KeyboardEvent.code (A S D F G H J K L / W E T Y U O P) to MIDI using the window's starting C. */
export function codeToMidi(code: string, startOctave: number): number | null {
  const clampedStart = Math.max(FULL_MIN_OCTAVE, Math.min(5, Math.round(startOctave)))
  const baseMidi = (clampedStart + 1) * 12
  return keyToMidi(code, baseMidi)
}

/** Return the computer-keyboard cap label (e.g. 'A', 'W', 'S') for a MIDI note in the current octave window. */
export function midiToKeyCap(midi: number, startOctave: number): string | null {
  const baseMidi = (startOctave + 1) * 12
  const offset = midi - baseMidi
  return OFFSET_TO_CAP[offset] ?? null
}

/** Check whether a keyboard event is a shift-octave shortcut (Z / X). */
export function codeToOctaveShift(code: string): -1 | 1 | null {
  if (code === OCTAVE_DOWN_CODE) return -1
  if (code === OCTAVE_UP_CODE) return 1
  return null
}

/** True when the user is typing inside an input/textarea/select/contentEditable element. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const el = target as { tagName?: string; isContentEditable?: boolean }
  if (el.isContentEditable) return true
  const tag = el.tagName?.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export function formatFullKeyLabel(midi: number, mode: FullLabelMode): string {
  if (mode === 'letter') {
    return pitchClass(midi) === 0 ? noteNameWithOctave(midi, 'letter') : noteName(midi, 'letter')
  }
  return noteName(midi, 'solfege')
}

/** Compute live treble-staff visual metadata for any piano MIDI note (natural or sharp). */
export function midiToStaffNote(midi: number): StaffNoteVisual | null {
  const sharp = isBlackKey(midi)
  const baseMidi = sharp ? midi - 1 : midi
  const step = midiToStep(baseMidi)
  if (step === null) return null
  return {
    midi,
    step,
    accidental: sharp,
    ledgers: ledgerSteps(step),
    stemUp: stemUp(step),
    color: noteColor(baseMidi) ?? '#e53935',
    ink: noteInk(baseMidi),
    solfege: noteName(midi, 'solfege'),
    letter: noteName(midi, 'letter'),
  }
}
