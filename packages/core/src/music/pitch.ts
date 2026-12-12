/** Pitch helpers. MIDI numbers: C4 = 60 (middle C). Framework-free. */

export const MIDI_C3 = 48
export const MIDI_C4 = 60
export const MIDI_C5 = 72
export const MIDI_C6 = 84
/** Piano range of the app: C3..C6 (37 keys). */
export const PIANO_MIN = MIDI_C3
export const PIANO_MAX = MIDI_C6

export type NameMode = 'solfege' | 'letter'

const SOLFEGE = [
  'Đô',
  'Đô',
  'Rê',
  'Rê',
  'Mi',
  'Pha',
  'Pha',
  'Son',
  'Son',
  'La',
  'La',
  'Si',
] as const
const LETTER = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'] as const
const BLACK = new Set([1, 3, 6, 8, 10])
/** Pitch class (0..11) -> index in the 7 natural note names (C=0 .. B=6), or -1 for black keys. */
const NATURAL_INDEX = [0, -1, 1, -1, 2, 3, -1, 4, -1, 5, -1, 6] as const
const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11] as const

/** Colours shared by beads, noteheads and keys (spec), indexed by natural index C..B. */
export const NOTE_COLORS = [
  '#e53935', // Đô
  '#fb8c00', // Rê
  '#fdd835', // Mi
  '#43a047', // Pha
  '#00acc1', // Son
  '#1e88e5', // La
  '#8e24aa', // Si
] as const

/** Text colour that stays readable on top of a note colour (Mi is yellow: dark ink). */
export const NOTE_INK = ['#fff', '#1f2421', '#1f2421', '#fff', '#1f2421', '#fff', '#fff'] as const

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12
}

/** Octave number in scientific pitch notation (C4 = 60 -> 4). */
export function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1
}

export function isBlackKey(midi: number): boolean {
  return BLACK.has(pitchClass(midi))
}

export function isNatural(midi: number): boolean {
  return !isBlackKey(midi)
}

export function isValidMidi(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 127
}

/** Index of the natural note (0 = Đô/C .. 6 = Si/B), or null for a black key. */
export function naturalIndex(midi: number): number | null {
  const i = NATURAL_INDEX[pitchClass(midi)] ?? -1
  return i < 0 ? null : i
}

/** Name without octave. Black keys get a sharp sign: "Đô♯", "F♯". */
export function noteName(midi: number, mode: NameMode = 'solfege'): string {
  const pc = pitchClass(midi)
  const base = (mode === 'solfege' ? SOLFEGE : LETTER)[pc] as string
  return BLACK.has(pc) ? `${base}♯` : base
}

/** Name with octave number: "C4", "Đô 4". */
export function noteNameWithOctave(midi: number, mode: NameMode = 'solfege'): string {
  const n = noteName(midi, mode)
  return mode === 'letter' ? `${n}${octaveOf(midi)}` : `${n} ${octaveOf(midi)}`
}

/** Colour of a natural note, or null for black keys. */
export function noteColor(midi: number): string | null {
  const i = naturalIndex(midi)
  return i === null ? null : (NOTE_COLORS[i] as string)
}

export function noteInk(midi: number): string {
  const i = naturalIndex(midi)
  return i === null ? '#fff' : (NOTE_INK[i] as string)
}

/** MIDI number of a natural note: naturalMidi(0, 4) = C4 = 60, naturalMidi(6, 4) = B4 = 71. */
export function naturalMidi(index: number, octave: number): number {
  return (octave + 1) * 12 + (NATURAL_PC[index] as number)
}

/** Frequency in Hz (A4 = 440). */
export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** All natural (white-key) pitches within [min, max], ascending. */
export function naturalsInRange(min: number, max: number): number[] {
  const out: number[] = []
  for (let m = min; m <= max; m++) if (isNatural(m)) out.push(m)
  return out
}
