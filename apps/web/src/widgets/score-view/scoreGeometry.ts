import type { AccidentalKind, MelodyInstrument, PercId, ScoreTimeSig } from '@vonhac/contracts'
import { noteName, type ScoreSystemLayout } from '@vonhac/core'
import type { getEditor } from '@/entities/score'
import { audio } from '@/shared/audio'
import { type Fit, G } from './fit'

export const PAD = 14
export const LANE_COL_W_DESKTOP = 116
export const LANE_COL_W_COMPACT = 76
export const CARD_PAD_X_DESKTOP = 12
export const CARD_PAD_X_COMPACT = 8
export const LANE_GAP_DESKTOP = 0
export const LANE_GAP_COMPACT = 0
export const SCROLL_TOP_PAD_PX = 40

/** Shared airy left margins for fallback Phrase Card & tinted Instrument Lane when lane column is hidden. */
export function laneGeometry(staffLeft: number): { cardX: number; laneLeft: number } {
  const cardX = Math.max(2, staffLeft - 42)
  const laneLeft = Math.max(cardX + 8, staffLeft - 34)
  return { cardX, laneLeft }
}

/** Real sheet-music staff lead-in left of Treble Clef (`|══ 𝄞`). */
export function staffDrawStart(staffLeft: number, paginated: boolean): number {
  return !paginated && staffLeft >= G * 2 ? staffLeft - G * 0.78 : staffLeft
}

export interface TrackRowBounds {
  primary: { top: number; bottom: number } | null
  extras: { id: string; instrument: MelodyInstrument; top: number; bottom: number }[]
  rhythms: { rowId: string; instrument: PercId; top: number; bottom: number }[]
  lastRowBottom: number
}

/**
 * Single source of truth for vertical track row bounds `[top, bottom]` (virtual px) shared by
 * Left Instrument Header Cells (`.sv-lane-badge`), Right Staff/Rhythm Track Bands (`.lane-band`),
 * Phrase Card framing, and drag-drop hit detection — guaranteeing 0.00px vertical alignment.
 */
export function computeTrackBounds(
  sys: ScoreSystemLayout,
  m: Fit['layout']['metrics'],
  showLyrics: boolean,
  hidden: boolean,
): TrackRowBounds {
  let primary: { top: number; bottom: number } | null = null
  let lastRowBottom = sys.y + sys.height - m.systemGap

  if (!hidden) {
    const top = sys.staff.topY - G * 2.15
    const lastLyric =
      showLyrics && sys.lyricLanes.length > 0
        ? sys.lyricLanes[sys.lyricLanes.length - 1]
        : undefined
    const bottom = lastLyric
      ? lastLyric.y + m.lyricLaneH / 2 + G * 0.35
      : Math.max(sys.staff.bottomY + G * 1.25, sys.staff.zoneBottom + G * 0.2)
    primary = { top, bottom }
    lastRowBottom = bottom
  }

  const extras = hidden
    ? []
    : sys.extraMelodies.map((em) => {
        const top = em.staff.topY - G * 2.0
        const bottom = Math.max(em.staff.bottomY + G * 1.25, em.staff.zoneBottom + G * 0.2)
        lastRowBottom = Math.max(lastRowBottom, bottom)
        return { id: em.id, instrument: em.instrument, top, bottom }
      })

  const rhythms = sys.rhythmRows.map((rl) => {
    // Tall scrollable rows reserve extra upper padding above the stem so band spacing stays crisp and balanced.
    const topOffset = rl.height >= G * 7.5 ? G * 1.1 : G * 0.72
    const top = rl.top + topOffset
    const bottom = rl.top + rl.height
    lastRowBottom = Math.max(lastRowBottom, bottom)
    return { rowId: rl.rowId, instrument: rl.instrument, top, bottom }
  })

  return { primary, extras, rhythms, lastRowBottom }
}

/** Saturated elementary rainbow notehead palette (C..B). */
export const V8_NOTE_FILL: Record<number, string> = {
  0: '#ee3b3b', // Đô
  2: '#ff8a1d', // Rê
  4: '#f2c200', // Mi
  5: '#22b14c', // Pha
  7: '#00a8b5', // Son
  9: '#2b75f0', // La
  11: '#8e44ec', // Si
}

/** High-contrast solfège badge ink per pitch class. */
export const SOLFEGE_INK: Record<number, string> = {
  0: '#c62828', // Đô
  2: '#c25900', // Rê
  4: '#8a6300', // Mi
  5: '#1b7a38', // Pha
  7: '#007882', // Son
  9: '#1d5bbf', // La
  11: '#6e28b5', // Si
}

/** Soft pastel pill tint behind each solfège badge. */
export const SOLFEGE_BG: Record<number, string> = {
  0: '#fff1f1',
  2: '#fff6eb',
  4: '#fefce8',
  5: '#effdf3',
  7: '#ecfeff',
  9: '#eff6ff',
  11: '#f5f3ff',
}

export function v8PitchColor(midi: number): string {
  const pc = ((midi % 12) + 12) % 12
  return V8_NOTE_FILL[pc] ?? '#231914'
}

/** True when a verse-0 lyric syllable duplicates the note's Vietnamese solfège name (including Fa/Pha). */
export function matchesNoteSolfege(lyric: string | undefined, midi: number): boolean {
  if (!lyric) return false
  const clean = lyric.trim().toLowerCase()
  if (!clean) return false
  const expected = noteName(midi).toLowerCase()
  return clean === expected || (expected === 'pha' && clean === 'fa')
}

export type Ghost =
  | {
      kind: 'note'
      x: number
      y: number
      p: number
      rest: boolean
      bar: number
      ledgers: number[]
      staffTopY: number
      staffLeft: number
      staffRight: number
    }
  | { kind: 'slot'; x: number; y: number; w: number; bar: number }
  | { kind: 'lane'; x: number; y: number }
  | null

export type DragDropZone =
  | { kind: 'blank-sheet'; label: string }
  | { kind: 'append-zone'; label: string }
  | { kind: 'clef-slot' }
  | { kind: 'timesig-slot'; sig?: ScoreTimeSig }
  | { kind: 'barline-edge'; sysIndex: number }
  | { kind: 'endbar-slot' }
  | {
      kind: 'melody-lane'
      trackId: string
      sysIndex: number
      instrument: MelodyInstrument
      label: string
    }
  | { kind: 'perc-lane'; rowId: string; percId: PercId; label: string }
  | {
      kind: 'modifier-note'
      modifier: 'dot' | 'tie' | AccidentalKind
      bar: number
      index: number
      trackId: string
      x: number
      y: number
      label: string
    }
  | null

export const SHORT_SHAPE_LABEL: Record<number, string> = {
  16: 'Tròn',
  8: 'Trắng',
  4: 'Đen',
  2: 'Móc đơn',
  1: 'Móc kép',
}

export const REST_SHAPE_LABEL: Record<number, string> = {
  16: 'Lặng tròn',
  8: 'Lặng trắng',
  4: 'Lặng đen',
  2: 'Lặng đơn',
  1: 'Lặng kép',
}

export function toggleDottedDuration(d: number): number | null {
  if (d === 4) return 6
  if (d === 6) return 4
  if (d === 8) return 12
  if (d === 12) return 8
  if (d === 2) return 3
  if (d === 3) return 2
  return null
}

export interface SparkleBurst {
  id: number
  x: number
  y: number
}

export const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function playSnapChime(baseMidi = 72) {
  void audio.unlock()
  const t = audio.now() + 0.008
  audio.noteWith('xylophone', baseMidi, t, 0.22)
  audio.noteWith('xylophone', baseMidi + 4, t + 0.055, 0.3)
}

export function playFanfareChime() {
  void audio.unlock()
  const t = audio.now() + 0.01
  const notes = [72, 76, 79, 84]
  notes.forEach((midi, idx) => {
    audio.noteWith('xylophone', midi, t + idx * 0.07, idx === notes.length - 1 ? 0.55 : 0.26)
  })
}

export function handleX(
  systems: ScoreSystemLayout[] | undefined,
  sel: ReturnType<typeof getEditor>['selection'],
  focusedTrackId: string | null,
): number {
  if (sel?.kind !== 'note') return 0
  const tid = sel.trackId ?? 'melody'
  for (const sys of systems ?? []) {
    const notes =
      focusedTrackId === tid
        ? sys.notes
        : tid === 'melody'
          ? sys.notes
          : (sys.extraMelodies.find((x) => x.id === tid)?.notes ?? [])
    const n = notes.find((x) => x.bar === sel.bar && x.index === sel.index)
    if (n) return n.x
  }
  return 0
}

export function sameGhost(a: Ghost, b: Ghost): boolean {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind) return false
  if (a.kind === 'note' && b.kind === 'note') return a.x === b.x && a.p === b.p && a.rest === b.rest
  return a.x === b.x && a.y === b.y
}
