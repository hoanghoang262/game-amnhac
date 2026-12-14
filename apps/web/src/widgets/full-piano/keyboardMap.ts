import type { DraftSurface, MelodyInstrument, PercId } from '@vonhac/contracts'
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
import type { TimbreId } from '@/shared/audio'
import type { InstrumentArtId } from '@/shared/ui'

export type FullOctaveZoom = 1 | 2 | 3
export type FullLabelMode = 'solfege' | 'letter'
export type MelodicSurfaceId = MelodyInstrument
export type PlaygroundInstrumentId = DraftSurface

export interface PlaygroundInstrumentMeta {
  readonly id: PlaygroundInstrumentId
  readonly label: string
  readonly artId: InstrumentArtId
  readonly surfaceLabel: string
  readonly emptyPrompt: string
  readonly isPercussion: boolean
}

export const PLAYGROUND_INSTRUMENTS: readonly PlaygroundInstrumentMeta[] = [
  {
    id: 'piano',
    label: 'Đàn piano',
    artId: 'piano',
    surfaceLabel: 'Đàn Cầu Vồng',
    emptyPrompt: 'Chạm phím đàn cầu vồng',
    isPercussion: false,
  },
  {
    id: 'xylophone',
    label: 'Mộc cầm',
    artId: 'xylophone',
    surfaceLabel: 'Mộc Cầm Cầu Vồng',
    emptyPrompt: 'Gõ thanh gỗ mộc cầm',
    isPercussion: false,
  },
  {
    id: 'sao',
    label: 'Sáo trúc',
    artId: 'sao',
    surfaceLabel: 'Sáo Trúc Đồng Quê',
    emptyPrompt: 'Chạm ống sáo trúc để thổi',
    isPercussion: false,
  },
  {
    id: 'dan-bau',
    label: 'Đàn bầu',
    artId: 'dan-bau',
    surfaceLabel: 'Đàn Bầu Việt Nam',
    emptyPrompt: 'Gảy dây đàn bầu theo phím màu',
    isPercussion: false,
  },
  {
    id: 'percussion',
    label: 'Bộ gõ',
    artId: 'trong',
    surfaceLabel: 'Bộ Gõ Lớp Học',
    emptyPrompt: 'Chạm mặt trống để gõ nhịp',
    isPercussion: true,
  },
] as const

export interface PercussionPadMeta {
  readonly id: PercId
  readonly label: string
  readonly soundWord: string
  readonly keyCap: string
  readonly digitCode: string
  readonly numpadCode: string
  readonly accentColor: string
  readonly tintBg: string
  readonly rimColor: string
}

export const PERCUSSION_PADS: readonly PercussionPadMeta[] = [
  {
    id: 'trong',
    label: 'Trống',
    soundWord: 'Tùng!',
    keyCap: '1',
    digitCode: 'Digit1',
    numpadCode: 'Numpad1',
    accentColor: '#d93829',
    tintBg: '#fff1ee',
    rimColor: '#9e1f14',
  },
  {
    id: 'thanh-phach',
    label: 'Thanh phách',
    soundWord: 'Cắc!',
    keyCap: '2',
    digitCode: 'Digit2',
    numpadCode: 'Numpad2',
    accentColor: '#b86524',
    tintBg: '#fff4e6',
    rimColor: '#7a3e10',
  },
  {
    id: 'song-loan',
    label: 'Song loan',
    soundWord: 'Cốc!',
    keyCap: '3',
    digitCode: 'Digit3',
    numpadCode: 'Numpad3',
    accentColor: '#2e8540',
    tintBg: '#eefaf0',
    rimColor: '#1b5727',
  },
  {
    id: 'triangle',
    label: 'Trai-en-gô',
    soundWord: 'Keng!',
    keyCap: '4',
    digitCode: 'Digit4',
    numpadCode: 'Numpad4',
    accentColor: '#00838f',
    tintBg: '#ebfafc',
    rimColor: '#005660',
  },
  {
    id: 'tambourine',
    label: 'Tem-bơ-rin',
    soundWord: 'Xèng!',
    keyCap: '5',
    digitCode: 'Digit5',
    numpadCode: 'Numpad5',
    accentColor: '#d48b0c',
    tintBg: '#fff9e4',
    rimColor: '#8c5704',
  },
  {
    id: 'maracas',
    label: 'Ma-ra-cát',
    soundWord: 'Xắc!',
    keyCap: '6',
    digitCode: 'Digit6',
    numpadCode: 'Numpad6',
    accentColor: '#2563eb',
    tintBg: '#eff6ff',
    rimColor: '#1d4ed8',
  },
  {
    id: 'vo-tay',
    label: 'Vỗ tay',
    soundWord: 'Bốp!',
    keyCap: '7',
    digitCode: 'Digit7',
    numpadCode: 'Numpad7',
    accentColor: '#e05a47',
    tintBg: '#fff0ed',
    rimColor: '#9c2d1f',
  },
  {
    id: 'giam-chan',
    label: 'Giậm chân',
    soundWord: 'Thịch!',
    keyCap: '8',
    digitCode: 'Digit8',
    numpadCode: 'Numpad8',
    accentColor: '#3949ab',
    tintBg: '#eef1fd',
    rimColor: '#212c70',
  },
] as const

const CODE_TO_PERC: Record<string, PercId> = Object.fromEntries(
  PERCUSSION_PADS.flatMap((pad) => [
    [pad.digitCode, pad.id],
    [pad.numpadCode, pad.id],
  ]),
)

const PERC_BY_ID: Record<PercId, PercussionPadMeta> = Object.fromEntries(
  PERCUSSION_PADS.map((pad) => [pad.id, pad]),
) as Record<PercId, PercussionPadMeta>

const INSTRUMENT_BY_ID: Record<PlaygroundInstrumentId, PlaygroundInstrumentMeta> =
  Object.fromEntries(PLAYGROUND_INSTRUMENTS.map((inst) => [inst.id, inst])) as Record<
    PlaygroundInstrumentId,
    PlaygroundInstrumentMeta
  >

/** Map any legacy or current `TimbreId` or `PlaygroundInstrumentId` to one of the 5 surfaces. */
export function resolvePlaygroundInstrument(
  initial?: TimbreId | PlaygroundInstrumentId,
): PlaygroundInstrumentId {
  if (!initial || initial === 'piano') return 'piano'
  if (initial === 'percussion') return 'percussion'
  if (initial === 'xylophone' || initial === 'musicbox') return 'xylophone'
  if (initial === 'sao' || initial === 'flute') return 'sao'
  if (initial === 'dan-bau') return 'dan-bau'
  return 'piano'
}

export function getPlaygroundInstrumentMeta(id: PlaygroundInstrumentId): PlaygroundInstrumentMeta {
  return INSTRUMENT_BY_ID[id]
}

/** Map KeyboardEvent.code (`Digit1`–`Digit7`, `Numpad1`–`Numpad7`) to a percussion pad ID. */
export function codeToPercId(code: string): PercId | null {
  return CODE_TO_PERC[code] ?? null
}

export function percIdToMeta(id: PercId): PercussionPadMeta {
  return PERC_BY_ID[id]
}

/** Smooth linear graduation from longest (index 0, low pitch) to shortest (index count-1, high pitch). */
export function graduatedRatio(
  index: number,
  count: number,
  minRatio: number,
  maxRatio: number,
): number {
  if (count <= 1) return maxRatio
  const clampedIdx = Math.max(0, Math.min(count - 1, index))
  const t = clampedIdx / (count - 1)
  return maxRatio - t * (maxRatio - minRatio)
}

export const FULL_MIN_OCTAVE = 3
export const FULL_MAX_OCTAVE = 6
export const KEY_FOCUS_MIN_OCTAVE = FULL_MIN_OCTAVE
export const KEY_FOCUS_MAX_OCTAVE = 5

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

/** Clamp the computer-keyboard focus octave inside the currently visible octave window. */
export function clampKeyFocusOctave(
  zoom: FullOctaveZoom,
  startOctave: number,
  keyFocusOctave: number,
): number {
  const start = clampFullStartOctave(zoom, startOctave)
  const minFocus = start
  const maxFocus = Math.min(KEY_FOCUS_MAX_OCTAVE, start + zoom - 1)
  return Math.max(minFocus, Math.min(maxFocus, Math.round(keyFocusOctave)))
}

/**
 * Shift computer-keyboard focus (`Z` / `X`) by 1 octave:
 * Moves `keyFocusOctave` inside the visible 2/3-octave frame FIRST, and only shifts the
 * visible window `startOctave` once `keyFocusOctave` reaches the edge of the visible frame.
 */
export function shiftKeyboardFocus(
  zoom: FullOctaveZoom,
  startOctave: number,
  keyFocusOctave: number,
  delta: -1 | 1,
): { startOctave: number; keyFocusOctave: number } {
  const curStart = clampFullStartOctave(zoom, startOctave)
  const curFocus = clampKeyFocusOctave(zoom, curStart, keyFocusOctave)
  const minFocusInFrame = curStart
  const maxFocusInFrame = Math.min(KEY_FOCUS_MAX_OCTAVE, curStart + zoom - 1)
  const targetFocus = curFocus + delta

  if (targetFocus >= minFocusInFrame && targetFocus <= maxFocusInFrame) {
    return { startOctave: curStart, keyFocusOctave: targetFocus }
  }

  const nextStart = shiftFullStartOctave(zoom, curStart, delta)
  if (nextStart === curStart) {
    return { startOctave: curStart, keyFocusOctave: curFocus }
  }

  const nextFocus = clampKeyFocusOctave(zoom, nextStart, targetFocus)
  return { startOctave: nextStart, keyFocusOctave: nextFocus }
}

/** Format the Vietnamese solfège range currently covered by computer keys `A..'` inside `win`. */
export function formatKeyboardZoneRange(
  keyFocusOctave: number,
  win: Pick<FullOctaveWindow, 'minMidi' | 'maxMidi'>,
): string {
  const clampedFocus = Math.max(
    KEY_FOCUS_MIN_OCTAVE,
    Math.min(KEY_FOCUS_MAX_OCTAVE, Math.round(keyFocusOctave)),
  )
  const startMidi = Math.max(win.minMidi, (clampedFocus + 1) * 12)
  const endMidi = Math.min(win.maxMidi, (FULL_MAX_OCTAVE + 1) * 12, (clampedFocus + 1) * 12 + 17)
  return `${noteNameWithOctave(startMidi, 'solfege')} – ${noteNameWithOctave(endMidi, 'solfege')}`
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
