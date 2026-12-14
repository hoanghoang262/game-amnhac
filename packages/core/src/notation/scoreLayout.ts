import {
  type AccidentalKind,
  barCapacity,
  type ColumnGrid,
  type KeySig,
  MAX_PITCH,
  type MelodyInstrument,
  type MelodyTrack,
  MIN_PITCH,
  type PercId,
  type RhythmHit,
  type Score,
  type ScoreNote,
} from '@vonhac/contracts'
import { ledgerSteps, midiToStep, type StaffGeometry, yToMidi } from '../music/staff'
import {
  BEAT_TICKS,
  barCount,
  barStartTick,
  capacityOf,
  hasPickup,
  keyAccidental,
  keySignatureGlyphs,
  nextNoteRefInBars,
  noteAccidentalSemitones,
  noteSoundingMidi,
  startTicks,
  ticksUsed,
} from '../score/model'

/** All sizes derive from `gap` (distance between two staff lines, px). */
export interface ScoreMetrics {
  gap: number
  sidePad: number
  clefW: number
  keyAccW: number
  sigW: number
  barPad: number
  endPad: number
  /** Room above the top line (G5 head and stems). */
  topPad: number
  /** Room under the bottom line (A3 ledgers, down stems). */
  bottomPad: number
  lyricLaneH: number
  /** A rhythm row is about 3 gaps tall: stems, heads, a syllable line. */
  rhythmRowH: number
  systemGap: number
  stemLen: number
  rhythmStemLen: number
  headRx: number
  headRy: number
  beamThickness: number
  beamGap: number
  /** x offset of a head from the start of its tick column. */
  headInset: number
  /** Narrowest column: head width plus a gap. A column is never narrower than this. */
  minCol: number
  lyricFontPx: number
  syllableFontPx: number
}

export function scoreMetrics(gap = 20, over: Partial<ScoreMetrics> = {}): ScoreMetrics {
  const k = gap / 20
  return {
    gap,
    sidePad: 24 * k,
    clefW: 68 * k,
    keyAccW: 14 * k,
    sigW: 40 * k,
    barPad: 26 * k,
    endPad: 18 * k,
    topPad: gap * 2.05,
    bottomPad: gap * 2.65,
    lyricLaneH: gap * 1.3,
    rhythmRowH: gap * 3.4,
    systemGap: gap * 1.0,
    stemLen: gap * 3.85,
    rhythmStemLen: gap * 2.7,
    headRx: gap * 0.65,
    headRy: gap * 0.48,
    beamThickness: gap * 0.48,
    beamGap: gap * 0.18,
    headInset: gap * 0.65 + 1.5,
    minCol: gap * 1.3 + gap * 0.42,
    lyricFontPx: gap * 1.1,
    syllableFontPx: gap * 0.8,
    ...over,
  }
}

export interface ScoreLayoutOptions {
  width: number
  /** Available height of the score area in px. With it (and no `gap`) the gap shrinks (down to 14) so 2 systems fit, else 1 system per page. */
  height?: number
  /** Staff gap in px (default 20). */
  gap?: number
  /** Most normal bars per system (default 4); as many as fit are used. */
  barsPerSystem?: number
  /** Default 2; reduced to what fits `height`. Pass `Infinity` (or `scrollable: true`) for 1 continuous vertical sheet. */
  systemsPerPage?: number
  /** Place all systems on a single scrollable vertical page (equivalent to `systemsPerPage: Infinity`). */
  scrollable?: boolean
  /** Width estimate of a text at a font size; default 0.6 em per character. */
  textWidth?: (text: string, fontPx: number) => number
  /** Grid of empty positions after a bar's content (for hit-testing; default 2 = eighth). */
  slotTicks?: number
  metrics?: Partial<ScoreMetrics>
  /**
   * Rhythm-only view: no staff, key signature, lyric lanes or melody hints; the rhythm rows take
   * the page. A view rule only (the caller decides when); the score itself is not changed.
   */
  hideMelody?: boolean
  /**
   * Focus view ("Tập trung 1 nhạc cụ"): when set to `'melody'` or an `extraMelodies` track id,
   * lays out ONLY that melodic track as the primary staff (plus any rhythm rows) without modifying
   * the score.
   */
  focusTrackId?: string
  /**
   * Optional Master Column Grid density (`2`, `3`, or `4` normal bars per system): aligns vertical
   * barlines to 0.00px across all systems with page-wide dense-bar fallback (`4 -> 3 -> 2`).
   */
  masterColumns?: ColumnGrid | 2
  /**
   * Configurable tap hit-test pitch clamp (defaults to `{ min: MIN_PITCH (57), max: MAX_PITCH (79) }`).
   */
  tapPitchRange?: { min: number; max: number }
}

export type HeadKind = 'filled' | 'open' | 'whole'

interface ItemBase {
  /** Score bar index (0 is the pickup when there is one). */
  bar: number
  index: number
  /** Start tick inside the bar / absolute from the start of the score (sixteenths). */
  tick: number
  absTick: number
  d: number
  rest: boolean
  /** Shared column x: melody notes and rhythm hits at the same tick have the same x. */
  x: number
  /** Notehead centre y (rests: middle line / row centre), page-local. */
  y: number
  stemUp: boolean
  stemX: number
  /** End of the stem (null = no stem: whole notes, rests). Beamed stems end on their beam. */
  stemEndY: number | null
  flags: number
  dots: number
  head: HeadKind | null
  /** For rests: 16 whole, 8 half, 4 quarter, 2 eighth, 1 sixteenth. */
  restBase: number | null
  beamed: boolean
}
export interface ScoreNoteLayout extends ItemBase {
  p: number | null
  step: number | null
  /** y of each ledger line, ordered outward from the staff. */
  ledgers: number[]
  /** Tied to the note at the very next tick with the same sounding pitch (a tie is drawn). */
  tied: boolean
  lyric: (string | null)[]
  /** Displayed accidental glyph (present only when an accidental is drawn for this note). */
  accidental?: AccidentalKind
  /** Center x of the displayed accidental glyph (present only when `accidental` is set). */
  accidentalX?: number
}
export interface ScoreHitLayout extends ItemBase {
  rowId: string
  syllable?: string
  /** y of the syllable text line. */
  syllableY: number
}
export interface BeamSegment {
  level: 1 | 2
  /** Indices into the beam's `items`. from === to is a stub toward `stub`. */
  from: number
  to: number
  stub?: 'left' | 'right'
}
export interface ScoreBeamLayout<T extends ItemBase> {
  items: T[]
  up: boolean
  x1: number
  y1: number
  x2: number
  y2: number
  segments: BeamSegment[]
}
export interface ScoreTieLayout {
  from: { bar: number; index: number }
  to: { bar: number; index: number }
  x1: number
  x2: number
  y: number
  /** Curve bulges above the heads (stem down) or below (stem up). */
  above: boolean
  /** Continues past the end of this system ('right') or comes from the previous one ('left'). */
  open?: 'left' | 'right'
}
export interface ScoreBarLayout {
  index: number
  system: number
  page: number
  x: number
  width: number
  innerX: number
  /** Average width of a sixteenth (informative: columns are NOT evenly spaced, use `tickX`). */
  unit: number
  ticks: number
  startTick: number
  isPickup: boolean
  /** Barline at the right edge. */
  end: 'single' | 'final'
  /** Column model: x (relative to `innerX`, before the head inset) at start ticks, content end and bar end. */
  knots: { tick: number; x: number }[]
}
export interface KeyGlyphLayout {
  kind: 'flat' | 'sharp'
  step: number
  x: number
  y: number
}
export interface RhythmRowLayout {
  rowId: string
  instrument: PercId
  /** Page-local top and height of the row band; heads sit on `headY`. */
  top: number
  height: number
  headY: number
  /** x / y of the instrument picture (in the header area). */
  iconX: number
  iconY: number
}
export interface LyricLayout {
  verse: number
  text: string
  x: number
  y: number
  bar: number
  index: number
}
export interface ExtraMelodySlotLayout {
  bar: number
  tick: number
  absTick: number
  x: number
}
export interface ExtraMelodySystemLayout {
  id: string
  instrument: MelodyInstrument
  /** Page-local top line y of this extra melody staff (same as `staff.topY`). */
  staffTop: number
  staff: {
    topY: number
    bottomY: number
    left: number
    right: number
    zoneBottom: number
    solfegeY: number
  }
  keyGlyphs: KeyGlyphLayout[]
  bars: ScoreBarLayout[]
  notes: ScoreNoteLayout[]
  beams: ScoreBeamLayout<ScoreNoteLayout>[]
  ties: ScoreTieLayout[]
  /** Empty tick slot positions after each bar's content (grid = `slotTicks`, default 2). */
  slots: ExtraMelodySlotLayout[]
}
export interface ScoreSystemLayout {
  index: number
  page: number
  indexInPage: number
  /** Page-local top and height. */
  y: number
  height: number
  firstBar: number
  barCount: number
  header: { clefX: number; keyX: number; sigX: number | null; startX: number }
  keyGlyphs: KeyGlyphLayout[]
  timeSig: { x: number; num: number; den: number } | null
  /** Page-local y of the bottom of the staff zone (ledgers included) and of every lyric lane. */
  staff: {
    topY: number
    bottomY: number
    left: number
    right: number
    zoneBottom: number
    solfegeY: number
  }
  lyricLanes: { verse: number; y: number }[]
  extraMelodies: ExtraMelodySystemLayout[]
  rhythmRows: RhythmRowLayout[]
  bars: ScoreBarLayout[]
  notes: ScoreNoteLayout[]
  hits: ScoreHitLayout[]
  beams: ScoreBeamLayout<ScoreNoteLayout>[]
  hitBeams: ScoreBeamLayout<ScoreHitLayout>[]
  ties: ScoreTieLayout[]
  lyrics: LyricLayout[]
}
export interface ScorePageLayout {
  index: number
  height: number
  systems: ScoreSystemLayout[]
}
export interface ScoreLayout {
  width: number
  metrics: ScoreMetrics
  /** Most normal bars on any system (<= the requested maximum). */
  barsPerSystem: number
  systemsPerPage: number
  /** Rhythm-only view (see `ScoreLayoutOptions.hideMelody`): the staff and lyric lanes have no height. */
  melodyHidden: boolean
  /** Track id focused by `ScoreLayoutOptions.focusTrackId`, or null when showing the full band. */
  focusedTrackId: string | null
  /** Height of one system (all are equal). */
  systemHeight: number
  systems: ScoreSystemLayout[]
  pages: ScorePageLayout[]
  /** Every bar by score bar index. */
  bars: ScoreBarLayout[]
  /** Custom tap hit-test pitch clamp when passed via `ScoreLayoutOptions.tapPitchRange`. */
  tapPitchRange?: { min: number; max: number }
}

// ---- accidentals (A3) ----

function kindForAlt(alt: -1 | 0 | 1): AccidentalKind {
  return alt === 1 ? 'sharp' : alt === -1 ? 'flat' : 'natural'
}

/**
 * Pure per-bar accidental display solver (A3):
 * - Seeds each staff step from `keyAccidental(key, midi)`.
 * - Cross-bar tie continuation at index 0 (`tiedInSoundingMidi === noteSoundingMidi(notes[0], key, 0)`)
 *   hides its glyph WITHOUT updating `activeAlterationByStep`, so a subsequent re-struck note in
 *   the same bar (`F#~ | F# F#`) shows its accidental cleanly.
 * - Intra-bar tie continuations likewise hide their glyph.
 * - Any note whose sounding alteration differs from the bar's active alteration for its step shows
 *   its glyph (`'sharp' | 'flat' | 'natural'`) and updates the bar's active state for that step.
 */
export function displayAccidentals(
  notes: readonly ScoreNote[],
  key: KeySig,
  tiedInSoundingMidi: number | null = null,
): (AccidentalKind | null)[] {
  const activeByStep = new Map<number, -1 | 0 | 1>()
  const out: (AccidentalKind | null)[] = []

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i] as ScoreNote
    if (n.p === null) {
      out.push(null)
      continue
    }
    const step = midiToStep(n.p)
    if (step === null) {
      out.push(null)
      continue
    }
    const sounding = noteSoundingMidi(n, key, 0)
    const desiredAlt = noteAccidentalSemitones(n, key)

    if (i === 0 && tiedInSoundingMidi !== null && sounding === tiedInSoundingMidi) {
      out.push(null)
      continue
    }
    if (i > 0) {
      const prev = notes[i - 1] as ScoreNote
      if (prev.tie && noteSoundingMidi(prev, key, 0) === sounding) {
        out.push(null)
        continue
      }
    }

    const active = activeByStep.get(step) ?? keyAccidental(key, n.p)
    if (desiredAlt !== active) {
      out.push(kindForAlt(desiredAlt))
      activeByStep.set(step, desiredAlt)
    } else {
      out.push(null)
    }
  }
  return out
}

function tiedInMidiOf(score: Score, trackBars: readonly ScoreNote[][], bar: number): number | null {
  if (bar <= 0) return null
  const prevBar = trackBars[bar - 1]
  if (!prevBar || prevBar.length === 0) return null
  const prevLast = prevBar[prevBar.length - 1]
  if (!prevLast?.tie) return null
  if (ticksUsed(prevBar) !== capacityOf(score, bar - 1)) return null
  return noteSoundingMidi(prevLast, score.key, 0)
}

function pitchStepExtent(tracks: readonly MelodyTrack[]): { minStep: number; maxStep: number } {
  let minStep = 0
  let maxStep = 8
  for (const t of tracks) {
    for (const bar of t.bars) {
      for (const n of bar) {
        if (n.p === null) continue
        const s = midiToStep(n.p)
        if (s === null) continue
        if (s < minStep) minStep = s
        if (s > maxStep) maxStep = s
      }
    }
  }
  return { minStep, maxStep }
}

/**
 * Score-level pitch-extent dynamic padding (C3.1 + A2):
 * - Floored at `m.topPad` and `m.bottomPad`, so `57..79` (`step -4..9`) scores stay byte-identical.
 * - For `maxStep > 9` (`A5..C6`), grows `topPad` cleanly above upper ledger lines.
 * - For `minStep < -4` (`C3..G3`), derives `bottomPad` from the same lowest-ink + solfège-pill
 *   clearance math as `computeSolfegeY` when `score.showNoteNames` is enabled.
 */
function applyPitchExtentPads(
  m: ScoreMetrics,
  score: Pick<Score, 'showNoteNames'>,
  extent: { minStep: number; maxStep: number },
): ScoreMetrics {
  if (extent.minStep >= -4 && extent.maxStep <= 9) return m
  let topPad = m.topPad
  let bottomPad = m.bottomPad
  if (extent.maxStep > 9) {
    topPad = Math.max(topPad, (extent.maxStep - 8) * 0.5 * m.gap + m.gap * 1.65)
  }
  if (extent.minStep < -4) {
    const lowestInkOffset = -extent.minStep * 0.5 * m.gap + m.headRy
    if (score.showNoteNames) {
      const solfegeYOffset = Math.max(m.gap * 1.95, lowestInkOffset + m.gap * 0.95)
      bottomPad = Math.max(bottomPad, solfegeYOffset + m.gap * 1.15)
    } else {
      bottomPad = Math.max(bottomPad, lowestInkOffset + m.gap * 0.85)
    }
  }
  return topPad === m.topPad && bottomPad === m.bottomPad ? m : { ...m, topPad, bottomPad }
}

// ---- beaming ----

interface BeamItem {
  tick: number
  d: number
  rest: boolean
}

/**
 * Groups of consecutive notes shorter than a quarter that start in the same beat and follow each
 * other directly (rests and longer notes break a group). `phase` shifts the beat grid (pickup bar).
 * Returns index lists of length >= 2.
 */
export function beamGroups(items: readonly BeamItem[], phase = 0): number[][] {
  const out: number[][] = []
  let cur: number[] = []
  let curBeat = -1
  let end = -1
  const flush = () => {
    if (cur.length >= 2) out.push(cur)
    cur = []
  }
  items.forEach((it, i) => {
    if (it.rest || it.d >= BEAT_TICKS) {
      flush()
      end = -1
      return
    }
    const beat = Math.floor((it.tick + phase) / BEAT_TICKS)
    if (cur.length === 0 || beat !== curBeat || it.tick !== end) {
      flush()
      curBeat = beat
    }
    cur.push(i)
    end = it.tick + it.d
  })
  flush()
  return out
}

function segmentsFor(ds: readonly number[]): BeamSegment[] {
  const segs: BeamSegment[] = [{ level: 1, from: 0, to: ds.length - 1 }]
  let i = 0
  while (i < ds.length) {
    if (ds[i] !== 1) {
      i++
      continue
    }
    let j = i
    while (j + 1 < ds.length && ds[j + 1] === 1) j++
    if (j > i) segs.push({ level: 2, from: i, to: j })
    else segs.push({ level: 2, from: i, to: i, stub: i === ds.length - 1 ? 'left' : 'right' })
    i = j + 1
  }
  return segs
}

const DOTTED = new Set([3, 6, 12])
const baseOf = (d: number) => (DOTTED.has(d) ? (d * 2) / 3 : d)

function shape(d: number, rest: boolean) {
  const base = baseOf(d)
  return {
    dots: DOTTED.has(d) ? 1 : 0,
    flags: !rest && base === 1 ? 2 : !rest && base === 2 ? 1 : 0,
    head: rest
      ? null
      : base >= 16
        ? ('whole' as const)
        : base >= 8
          ? ('open' as const)
          : ('filled' as const),
    restBase: rest ? base : null,
    hasStem: !rest && base < 16,
  }
}

/** Place stems/beams for a group on one line; mutates the items' stemEndY. */
function applyBeam<T extends ItemBase>(
  items: T[],
  up: boolean,
  m: ScoreMetrics,
  stemLen: number = m.stemLen,
  midY?: number,
): ScoreBeamLayout<T> {
  const first = items[0] as T
  const last = items[items.length - 1] as T
  const sx = (it: T) => it.stemX
  const dir = up ? -1 : 1
  // Gently tame downward beam overhang when a downward-beamed group includes a low note below mid-staff.
  const effStemLen =
    !up && midY !== undefined && items.some((it) => it.y > midY)
      ? Math.min(stemLen, m.gap * 3.35)
      : stemLen
  const maxSlope = m.gap * 0.9
  let y1 = first.y + dir * effStemLen
  let y2 = last.y + dir * effStemLen
  if (up) {
    const hi = Math.min(y1, y2)
    y1 = Math.min(y1, hi + maxSlope)
    y2 = Math.min(y2, hi + maxSlope)
  } else {
    const lo = Math.max(y1, y2)
    y1 = Math.max(y1, lo - maxSlope)
    y2 = Math.max(y2, lo - maxSlope)
  }
  const span = sx(last) - sx(first) || 1
  const at = (x: number, a: number, b: number) => a + ((b - a) * (x - sx(first))) / span
  let deficit = 0
  for (const it of items) {
    const need = it.y + dir * effStemLen * 0.8
    const line = at(sx(it), y1, y2)
    deficit = Math.max(deficit, up ? line - need : need - line)
  }
  y1 += dir * deficit
  y2 += dir * deficit
  for (const it of items) it.stemEndY = at(sx(it), y1, y2)
  for (const it of items) it.beamed = true
  return {
    items,
    up,
    x1: sx(first),
    y1,
    x2: sx(last),
    y2,
    segments: segmentsFor(items.map((i) => i.d)),
  }
}

/**
 * Compute dynamic solfège baseline Y for one melodic staff lane, clearing every downward stem,
 * downward beam, downward flag, low notehead, and low ledger line by a safe margin.
 */
function computeSolfegeY(
  bottomY: number,
  notes: readonly ScoreNoteLayout[],
  beams: readonly ScoreBeamLayout<ScoreNoteLayout>[],
  m: ScoreMetrics,
): number {
  let lowestInk = bottomY
  for (const n of notes) {
    if (n.rest) continue
    lowestInk = Math.max(lowestInk, n.y + m.headRy)
    for (const ly of n.ledgers) lowestInk = Math.max(lowestInk, ly + m.headRy)
    if (!n.stemUp && n.stemEndY !== null) {
      const flagExtra = !n.beamed && n.flags > 0 ? m.gap * 0.25 : 0
      lowestInk = Math.max(lowestInk, n.stemEndY + flagExtra)
    }
  }
  for (const bm of beams) {
    if (!bm.up) {
      lowestInk = Math.max(lowestInk, Math.max(bm.y1, bm.y2) + m.beamThickness)
    }
  }
  return Math.max(bottomY + m.gap * 1.95, lowestInk + m.gap * 0.95)
}

// ---- layout ----

const defaultTextWidth = (text: string, fontPx: number) => text.length * 0.6 * fontPx

function headerWidth(score: Score, m: ScoreMetrics, first: boolean, hidden = false): number {
  const keyW = hidden ? 0 : keySignatureGlyphs(score.key).length * m.keyAccW
  return m.clefW + keyW + (keyW > 0 ? m.keyAccW * 0.5 : 0) + (first ? m.sigW : 0)
}

/** Natural height of a system's parts (everything but header and bars) in units of the gap. */
function systemHeightOf(
  m: ScoreMetrics,
  verses: number,
  rows: number,
  hidden = false,
  extraStaves = 0,
): number {
  if (hidden) return m.gap * 1.2 + m.gap * 0.35 + rows * m.rhythmRowH + m.systemGap
  const staffZoneH = m.topPad + m.gap * 4 + m.bottomPad
  return (
    staffZoneH +
    verses * m.lyricLaneH +
    extraStaves * staffZoneH +
    (rows > 0 ? m.gap * 0.35 : 0) +
    rows * m.rhythmRowH +
    m.systemGap
  )
}

interface BarColumns {
  starts: number[]
  /** Reserved accidental pre-width before each column (0 when no accidental is displayed). */
  pre: number[]
  /** Natural width of the column that starts at `starts[i]`. */
  widths: number[]
  contentEnd: number
  tailW: number
  /** Content (pre + columns + tail), without bar padding. */
  natural: number
}

/**
 * Column model of one bar. Every start tick of any visible track (primary melody, extra melodies,
 * lyrics, rhythm rows) is a column shared by all tracks. A column is as wide as its shortest
 * starting value needs (never below `minCol`) and as wide as the widest syllable under it. Ticks
 * without a column (inside a longer note, or in the empty tail) are placed by interpolation.
 */
function barColumns(
  score: Score,
  bar: number,
  m: ScoreMetrics,
  textWidth: (t: string, px: number) => number,
  visibleMelodies: readonly MelodyTrack[],
  includeLyrics: boolean,
): BarColumns {
  const cap = capacityOf(score, bar)
  const col = new Map<number, { d: number; text: number; pre: number }>()
  const add = (tick: number, d: number, text: number, pre = 0) => {
    const c = col.get(tick)
    if (c) {
      c.d = Math.min(c.d, d)
      c.text = Math.max(c.text, text)
      c.pre = Math.max(c.pre, pre)
    } else col.set(tick, { d, text, pre })
  }
  visibleMelodies.forEach((track, ti) => {
    const notes = track.bars[bar] ?? []
    const ns = startTicks(notes)
    const accs = displayAccidentals(notes, score.key, tiedInMidiOf(score, track.bars, bar))
    notes.forEach((n, i) => {
      let w = 0
      if (includeLyrics && ti === 0) {
        for (const t of n.lyric ?? [])
          if (t) w = Math.max(w, textWidth(t, m.lyricFontPx) + m.gap * 0.5)
      }
      const preW = accs[i] !== null ? m.gap * 1.1 : 0
      add(ns[i] as number, n.d, w, preW)
    })
  })
  for (const row of score.rhythm) {
    const hits = row.bars[bar] ?? []
    const hs = startTicks(hits)
    hits.forEach((h, i) => {
      const w = h.syllable ? textWidth(h.syllable, m.syllableFontPx) + m.gap * 0.4 : 0
      add(hs[i] as number, h.d, w)
    })
  }
  const starts = [...col.keys()].sort((a, b) => a - b)
  const pre = starts.map((s) => (col.get(s) as { pre: number }).pre)
  // Text is centred under its column, so two neighbours need half of each width between them.
  const widths = starts.map((s, i) => {
    const c = col.get(s) as { d: number; text: number }
    const next = i + 1 < starts.length ? col.get(starts[i + 1] as number) : undefined
    const text = next ? (c.text + next.text) / 2 : c.text
    return Math.max(m.minCol * (1 + 0.5 * Math.log2(c.d)), text)
  })
  let contentEnd = 0
  for (const s of starts) contentEnd = Math.max(contentEnd, s + (col.get(s) as { d: number }).d)
  contentEnd = Math.min(contentEnd, cap)
  const tailW = ((cap - contentEnd) * m.minCol) / 2 / 4 + (starts.length === 0 ? m.minCol * 0.5 : 0)
  const natural = widths.reduce((a, b) => a + b, 0) + pre.reduce((a, b) => a + b, 0) + tailW
  return { starts, pre, widths, contentEnd, tailW, natural }
}

function knotsOf(c: BarColumns, cap: number, f: number): { tick: number; x: number }[] {
  const k: { tick: number; x: number }[] = []
  let x = 0
  if (c.starts.length === 0 || (c.starts[0] as number) > 0) k.push({ tick: 0, x: 0 })
  c.starts.forEach((s, i) => {
    const preW = c.pre[i] ?? 0
    if (preW > 0) x += preW * f
    k.push({ tick: s, x })
    x += (c.widths[i] as number) * f
  })
  if (c.contentEnd > (k[k.length - 1] as { tick: number }).tick) k.push({ tick: c.contentEnd, x })
  k.push({ tick: cap, x: x + c.tailW * f })
  return k
}

/** x (relative to the bar's `innerX`, before the head inset) of a tick of the bar. */
export function barTickX(bar: Pick<ScoreBarLayout, 'knots'>, tick: number): number {
  const k = bar.knots
  if (tick <= (k[0] as { tick: number }).tick) return (k[0] as { x: number }).x
  for (let i = 1; i < k.length; i++) {
    const a = k[i - 1] as { tick: number; x: number }
    const b = k[i] as { tick: number; x: number }
    if (tick <= b.tick)
      return b.tick === a.tick ? b.x : a.x + ((b.x - a.x) * (tick - a.tick)) / (b.tick - a.tick)
  }
  return (k[k.length - 1] as { x: number }).x
}

/** Nearest tick column for an x relative to `innerX` + head inset (inverse of `barTickX`, rounded). */
export function barXTick(bar: Pick<ScoreBarLayout, 'knots' | 'ticks'>, rel: number): number {
  const k = bar.knots
  let t = 0
  if (rel <= (k[0] as { x: number }).x) t = (k[0] as { tick: number }).tick
  else {
    t = (k[k.length - 1] as { tick: number }).tick
    for (let i = 1; i < k.length; i++) {
      const a = k[i - 1] as { tick: number; x: number }
      const b = k[i] as { tick: number; x: number }
      if (rel <= b.x) {
        t = b.x === a.x ? b.tick : a.tick + ((b.tick - a.tick) * (rel - a.x)) / (b.x - a.x)
        break
      }
    }
  }
  return Math.max(0, Math.min(bar.ticks - 1, Math.round(t)))
}

/** Lay out the whole score for a width (and optionally a height). Pure; all coordinates are page-local. */
export function layoutScore(score: Score, opts: ScoreLayoutOptions): ScoreLayout {
  const textWidth = opts.textWidth ?? defaultTextWidth
  const maxBars = Math.max(1, Math.round(opts.barsPerSystem ?? 4))
  const slotStep = Math.max(1, Math.round(opts.slotTicks ?? 2))
  const continuous = opts.scrollable === true || opts.systemsPerPage === Number.POSITIVE_INFINITY
  let perPage = continuous
    ? Number.POSITIVE_INFINITY
    : Math.max(1, Math.round(opts.systemsPerPage ?? 2))
  let gap = opts.gap ?? 20

  // Resolve optional focusTrackId ("Tập trung 1 nhạc cụ") without modifying the score.
  const defaultPrimary: MelodyTrack = {
    id: 'melody',
    instrument: score.melody.instrument,
    bars: score.melody.bars,
  }
  let primaryTrack: MelodyTrack = defaultPrimary
  let extraTracks: readonly MelodyTrack[] = score.extraMelodies
  let focusedTrackId: string | null = null
  if (opts.focusTrackId === 'melody') {
    focusedTrackId = 'melody'
    extraTracks = []
  } else if (opts.focusTrackId !== undefined) {
    const found = score.extraMelodies.find((t) => t.id === opts.focusTrackId)
    if (found) {
      primaryTrack = found
      extraTracks = []
      focusedTrackId = found.id
    }
  }

  const hidden = opts.hideMelody === true && focusedTrackId === null && score.rhythm.length > 0
  const visibleExtraTracks: readonly MelodyTrack[] = hidden ? [] : extraTracks
  const primaryHasLyrics =
    primaryTrack.id === 'melody' ||
    primaryTrack.bars.some((b) => b.some((n) => n.lyric?.some((s) => !!s)))
  const lanes = hidden || !score.showLyrics || !primaryHasLyrics ? 0 : score.verses
  const rows = score.rhythm.length
  const extraCount = visibleExtraTracks.length
  const visibleMelodies: readonly MelodyTrack[] = hidden
    ? []
    : [primaryTrack, ...visibleExtraTracks]
  const stepExtent = pitchStepExtent(visibleMelodies)
  if (opts.height !== undefined) {
    const unitMetrics = applyPitchExtentPads(scoreMetrics(1, opts.metrics), score, stepExtent)
    const unit = systemHeightOf(unitMetrics, lanes, rows, hidden, extraCount)
    if (continuous) {
      if (opts.gap === undefined) {
        const g = Math.min(20, opts.height / (2.5 * unit))
        gap = Math.max(14, Math.floor(g * 2) / 2)
      }
    } else if (opts.gap === undefined) {
      const g = Math.min(20, opts.height / (perPage * unit))
      if (g >= 14) gap = Math.floor(g * 2) / 2
      else {
        perPage = 1
        gap = Math.max(8, Math.floor(Math.min(20, opts.height / unit) * 2) / 2)
      }
    } else perPage = Math.max(1, Math.min(perPage, Math.floor(opts.height / (unit * gap))))
  }
  const m = applyPitchExtentPads(scoreMetrics(gap, opts.metrics), score, stepExtent)
  const pickup = hasPickup(score) ? score.pickupTicks : 0
  const total = barCount(score)
  const cols = Array.from({ length: total }, (_, b) =>
    barColumns(score, b, m, textWidth, visibleMelodies, lanes > 0),
  )
  const need = (b: number) => m.barPad * 2 + (cols[b] as BarColumns).natural

  // Pack bars: explicit per-line `score.lineBars` (in scrollable sheet mode), Master Column Grid (`masterColumns`), or legacy greedy packing.
  const groups: number[][] = []
  const masterCols = opts.masterColumns
  const customLineBars =
    continuous && Array.isArray(score.lineBars) && score.lineBars.length > 0 ? score.lineBars : null
  let gridHeader0End = 0
  let gridStartX = 0
  let gridPickupW = 0
  let gridColW = 0
  let gridRawAvail = 0

  if (customLineBars !== null) {
    gridHeader0End = m.sidePad + headerWidth(score, m, true, hidden)
    gridPickupW = pickup > 0 ? Math.max(need(0), m.barPad * 2 + m.minCol) : 0
    gridStartX = gridHeader0End + gridPickupW
    gridRawAvail = Math.max(m.minCol, opts.width - gridStartX - m.sidePad - m.endPad)
    const baseCols = masterCols ?? 4
    let maxBarNeed = m.barPad * 2 + m.minCol
    for (let b = pickup ? 1 : 0; b < total; b++) {
      maxBarNeed = Math.max(maxBarNeed, need(b))
    }
    gridColW = Math.max(gridRawAvail / baseCols, maxBarNeed)
    let cursor = pickup ? 1 : 0
    customLineBars.forEach((lineCount, li) => {
      if (cursor >= total && groups.length > 0) return
      const g: number[] = []
      if (li === 0 && pickup) g.push(0)
      let normal = 0
      while (cursor < total && normal < lineCount) {
        g.push(cursor++)
        normal++
      }
      if (g.length > 0) groups.push(g)
    })
    while (cursor < total) {
      const g: number[] = []
      let normal = 0
      while (cursor < total && normal < baseCols) {
        g.push(cursor++)
        normal++
      }
      groups.push(g)
    }
  } else if (masterCols !== undefined) {
    gridHeader0End = m.sidePad + headerWidth(score, m, true, hidden)
    gridPickupW = pickup > 0 ? Math.max(need(0), m.barPad * 2 + m.minCol) : 0
    gridStartX = gridHeader0End + gridPickupW
    const rawAvail = Math.max(m.minCol, opts.width - gridStartX - m.sidePad - m.endPad)
    let maxBarNeed = m.barPad * 2 + m.minCol
    for (let b = pickup ? 1 : 0; b < total; b++) {
      maxBarNeed = Math.max(maxBarNeed, need(b))
    }
    let effCols: number = masterCols
    while (effCols > 2 && effCols * maxBarNeed > rawAvail * 1.28) {
      effCols--
    }
    gridColW = Math.max(rawAvail / effCols, maxBarNeed)
    let cursor = pickup ? 1 : 0
    while (cursor < total || groups.length === 0) {
      const first = groups.length === 0
      const g: number[] = []
      if (first && pickup) g.push(0)
      let normal = 0
      while (cursor < total && normal < effCols) {
        g.push(cursor++)
        normal++
      }
      groups.push(g)
      if (cursor >= total) break
    }
  } else {
    let cursor = pickup ? 1 : 0
    while (cursor < total || groups.length === 0) {
      const first = groups.length === 0
      const availW =
        opts.width - m.sidePad - headerWidth(score, m, first, hidden) - m.sidePad - m.endPad
      const g: number[] = []
      let used = 0
      if (first && pickup) {
        g.push(0)
        used += need(0)
      }
      let normal = 0
      while (cursor < total && normal < maxBars) {
        const w = need(cursor)
        if (normal > 0 && used + w > availW) break
        g.push(cursor++)
        used += w
        normal++
      }
      groups.push(g)
      if (cursor >= total) break
    }
  }
  const bps = Math.max(...groups.map((g) => g.filter((b) => !(pickup && b === 0)).length), 1)
  if (continuous) perPage = Math.max(1, groups.length)

  const sysH = systemHeightOf(m, lanes, rows, hidden, extraCount)
  const staffZoneH = m.topPad + m.gap * 4 + m.bottomPad
  const staffTopLocal = hidden ? m.gap * 1.2 : m.topPad
  const staffBottomLocal = hidden ? staffTopLocal : m.topPad + m.gap * 4
  const lanesTop = hidden ? staffBottomLocal : staffBottomLocal + m.bottomPad
  const extraMelodiesTop = lanesTop + lanes * m.lyricLaneH
  const rowsTop = extraMelodiesTop + extraCount * staffZoneH + (rows > 0 ? m.gap * 0.35 : 0)

  const systems: ScoreSystemLayout[] = []
  const allBars: ScoreBarLayout[] = []
  let widthNeeded = opts.width
  const glyphs = hidden ? [] : keySignatureGlyphs(score.key)

  groups.forEach((g, si) => {
    const first = si === 0
    const page = Math.floor(si / perPage)
    const inPage = si % perPage
    const top = inPage * sysH
    const bottomY = top + staffBottomLocal
    const clefX = m.sidePad
    const keyX = clefX + m.clefW
    const keyW = glyphs.length * m.keyAccW
    const sigX = first ? keyX + keyW + (keyW > 0 ? m.keyAccW * 0.5 : 0) : null
    const startX =
      customLineBars !== null || masterCols !== undefined
        ? first
          ? gridHeader0End
          : gridStartX
        : m.sidePad + headerWidth(score, m, first, hidden)
    let barWidths: number[]
    if (customLineBars !== null) {
      const normalInSys = Math.max(1, g.filter((b) => !(pickup && b === 0)).length)
      const baseCols = masterCols ?? 4
      if (normalInSys <= baseCols) {
        barWidths = g.map((b) => (pickup && b === 0 ? gridPickupW : gridColW))
      } else {
        // Dense multi-bar line (5..8 bars on this line): subdivide `gridRawAvail` cleanly on this single line
        let lineMaxNeed = m.barPad * 2 + m.minCol
        for (const b of g) {
          if (!(pickup && b === 0)) lineMaxNeed = Math.max(lineMaxNeed, need(b))
        }
        const colW = Math.max(gridRawAvail / normalInSys, lineMaxNeed)
        barWidths = g.map((b) => (pickup && b === 0 ? gridPickupW : colW))
      }
    } else if (masterCols !== undefined) {
      barWidths = g.map((b) => (pickup && b === 0 ? gridPickupW : gridColW))
    } else {
      const barsAvail = opts.width - startX - m.sidePad - m.endPad
      const isLast = si === groups.length - 1
      const fullCap = barCapacity(score.timeSig)
      const normalInSys = g.filter((b) => !(pickup && b === 0)).length
      const weights = g.map((b) => (pickup && b === 0 ? capacityOf(score, b) / fullCap : 1))
      const totalWeight = weights.reduce((a, b) => a + b, 0) || 1
      // Equal-baseline bar widths so placing the first note never jumps barlines!
      // A short last system keeps the same per-bar baseline as a full `maxBars` system.
      const sysTargetW =
        isLast && normalInSys < maxBars
          ? Math.min(barsAvail, (barsAvail * totalWeight) / maxBars)
          : barsAvail
      const minWidths = g.map((b) => m.barPad * 2 + (cols[b] as BarColumns).natural)
      barWidths = new Array<number>(g.length).fill(0)
      const locked = new Array<boolean>(g.length).fill(false)
      let remW = sysTargetW
      let remWeight = totalWeight
      for (let pass = 0; pass < g.length; pass++) {
        let lockedAny = false
        for (let i = 0; i < g.length; i++) {
          if (locked[i]) continue
          const share = remWeight > 0 ? (remW * (weights[i] as number)) / remWeight : 0
          if ((minWidths[i] as number) > share) {
            barWidths[i] = minWidths[i] as number
            locked[i] = true
            remW -= minWidths[i] as number
            remWeight -= weights[i] as number
            lockedAny = true
          }
        }
        if (!lockedAny) break
      }
      for (let i = 0; i < g.length; i++) {
        if (!locked[i]) {
          const share = remWeight > 0 ? (remW * (weights[i] as number)) / remWeight : 0
          barWidths[i] = Math.max(minWidths[i] as number, share)
        }
      }
    }
    const sysTotalBarsW = barWidths.reduce((a, b) => a + b, 0)
    widthNeeded = Math.max(widthNeeded, startX + sysTotalBarsW + m.sidePad + m.endPad)

    const makeKeyGlyphs = (staffBottom: number): KeyGlyphLayout[] =>
      glyphs.map((gl, i) => ({
        kind: gl.kind,
        step: gl.step,
        x: keyX + i * m.keyAccW + m.keyAccW / 2,
        y: staffBottom - (gl.step * m.gap) / 2,
      }))

    const sys: ScoreSystemLayout = {
      index: si,
      page,
      indexInPage: inPage,
      y: top,
      height: sysH,
      firstBar: g[0] ?? 0,
      barCount: g.length,
      header: { clefX, keyX, sigX, startX },
      keyGlyphs: makeKeyGlyphs(bottomY),
      timeSig:
        first && sigX !== null
          ? { x: sigX + m.sigW / 2, num: Number(score.timeSig[0]), den: 4 }
          : null,
      staff: {
        topY: top + staffTopLocal,
        bottomY,
        left: m.sidePad,
        right: 0,
        zoneBottom: hidden ? top : top + lanesTop,
        solfegeY: bottomY + m.gap * 1.95,
      },
      lyricLanes: Array.from({ length: lanes }, (_, v) => ({
        verse: v,
        y: top + lanesTop + (v + 0.5) * m.lyricLaneH,
      })),
      extraMelodies: visibleExtraTracks.map((em, ei) => {
        const emZoneTop = top + extraMelodiesTop + ei * staffZoneH
        const emStaffTop = emZoneTop + m.topPad
        const emBottomY = emStaffTop + m.gap * 4
        return {
          id: em.id,
          instrument: em.instrument,
          staffTop: emStaffTop,
          staff: {
            topY: emStaffTop,
            bottomY: emBottomY,
            left: m.sidePad,
            right: 0,
            zoneBottom: emBottomY + m.bottomPad,
            solfegeY: emBottomY + m.gap * 1.95,
          },
          keyGlyphs: makeKeyGlyphs(emBottomY),
          bars: [],
          notes: [],
          beams: [],
          ties: [],
          slots: [],
        }
      }),
      rhythmRows: score.rhythm.map((r, i) => {
        const rowTop = top + rowsTop + i * m.rhythmRowH
        return {
          rowId: r.id,
          instrument: r.instrument,
          top: rowTop,
          height: m.rhythmRowH,
          headY: rowTop + m.rhythmRowH * 0.64,
          iconX: m.sidePad + m.clefW / 2,
          iconY: rowTop + m.rhythmRowH / 2,
        }
      }),
      bars: [],
      notes: [],
      hits: [],
      beams: [],
      hitBeams: [],
      ties: [],
      lyrics: [],
    }

    let x = startX
    g.forEach((b, bi) => {
      const c = cols[b] as BarColumns
      const ticks = capacityOf(score, b)
      const width = barWidths[bi] as number
      const targetInner = Math.max(c.natural, width - m.barPad * 2)
      const slack = Math.max(0, targetInner - c.natural)
      const leadPad = Math.min(m.gap * 1.35, slack * 0.18)
      const effectiveInner = targetInner - leadPad * 1.35
      const fBar = c.natural > 0 ? effectiveInner / c.natural : 1
      const knots = knotsOf(c, ticks, fBar)
      const inner = (knots[knots.length - 1] as { x: number }).x
      const bar: ScoreBarLayout = {
        index: b,
        system: si,
        page,
        x,
        width,
        innerX: x + m.barPad + leadPad,
        unit: inner / ticks,
        ticks,
        startTick: barStartTick(score, b),
        isPickup: pickup > 0 && b === 0,
        end: b === total - 1 ? 'final' : 'single',
        knots,
      }
      sys.bars.push(bar)
      allBars[b] = bar
      x += width
    })
    sys.staff.right = x
    if (customLineBars !== null) {
      widthNeeded = Math.max(widthNeeded, x + m.sidePad + m.endPad)
    }
    for (const em of sys.extraMelodies) {
      em.staff.right = x
      em.bars = sys.bars
    }
    layoutBar(score, sys, m, bottomY, primaryTrack, visibleExtraTracks, slotStep)
    if (!hidden) {
      sys.staff.solfegeY = computeSolfegeY(sys.staff.bottomY, sys.notes, sys.beams, m)
      for (const em of sys.extraMelodies) {
        em.staff.solfegeY = computeSolfegeY(em.staff.bottomY, em.notes, em.beams, m)
      }
    }
    systems.push(sys)
  })

  // Propagate any extra downward solfège clearance uniformly into lane offsets & systemHeight
  // so downward stems/beams never collide with solfège above OR lyrics/next-staves/bar-numbers below.
  let finalSysH = sysH
  if (!hidden) {
    const solfRoom = score.showHandSigns ? m.gap * 2.55 : m.gap * 0.45
    let maxPrimExtra = 0
    const maxEmExtra = visibleExtraTracks.map(() => 0)
    for (const sys of systems) {
      if (sys.notes.some((n) => !n.rest)) {
        const needBottom = sys.staff.solfegeY + solfRoom
        const curBottom = sys.staff.bottomY + m.bottomPad
        if (needBottom > curBottom) {
          maxPrimExtra = Math.max(maxPrimExtra, needBottom - curBottom)
        }
      }
      sys.extraMelodies.forEach((em, ei) => {
        if (em.notes.some((n) => !n.rest)) {
          const needBottom = em.staff.solfegeY + solfRoom
          const curBottom = em.staff.bottomY + m.bottomPad
          if (needBottom > curBottom) {
            maxEmExtra[ei] = Math.max(maxEmExtra[ei] ?? 0, needBottom - curBottom)
          }
        }
      })
    }
    const extraPerSys = maxPrimExtra + maxEmExtra.reduce((a, b) => a + b, 0)
    if (extraPerSys > 0) {
      finalSysH = sysH + extraPerSys
      const shiftNotes = (notes: ScoreNoteLayout[], dy: number) => {
        if (dy === 0) return
        for (const n of notes) {
          n.y += dy
          if (n.stemEndY !== null) n.stemEndY += dy
          for (let i = 0; i < n.ledgers.length; i++) n.ledgers[i] = (n.ledgers[i] as number) + dy
        }
      }
      const shiftBeams = <T extends ItemBase>(beams: ScoreBeamLayout<T>[], dy: number) => {
        if (dy === 0) return
        for (const bm of beams) {
          bm.y1 += dy
          bm.y2 += dy
        }
      }
      for (const sys of systems) {
        const dSys = sys.indexInPage * extraPerSys
        sys.y += dSys
        sys.height = finalSysH
        sys.staff.topY += dSys
        sys.staff.bottomY += dSys
        sys.staff.solfegeY += dSys
        sys.staff.zoneBottom += dSys + maxPrimExtra
        for (const k of sys.keyGlyphs) k.y += dSys
        shiftNotes(sys.notes, dSys)
        shiftBeams(sys.beams, dSys)

        const dAfterPrim = dSys + maxPrimExtra
        for (const lane of sys.lyricLanes) lane.y += dAfterPrim
        for (const ly of sys.lyrics) ly.y += dAfterPrim

        let emAcc = dAfterPrim
        sys.extraMelodies.forEach((em, ei) => {
          const emExtra = maxEmExtra[ei] ?? 0
          em.staffTop += emAcc
          em.staff.topY += emAcc
          em.staff.bottomY += emAcc
          em.staff.solfegeY += emAcc
          em.staff.zoneBottom += emAcc + emExtra
          for (const k of em.keyGlyphs) k.y += emAcc
          shiftNotes(em.notes, emAcc)
          shiftBeams(em.beams, emAcc)
          emAcc += emExtra
        })

        const dRhythm = emAcc
        for (const rl of sys.rhythmRows) {
          rl.top += dRhythm
          rl.headY += dRhythm
          rl.iconY += dRhythm
        }
        for (const h of sys.hits) {
          h.y += dRhythm
          if (h.stemEndY !== null) h.stemEndY += dRhythm
          h.syllableY += dRhythm
        }
        shiftBeams(sys.hitBeams, dRhythm)
      }
    }
  }

  // Ties (may cross barlines and systems): only to the note at the very next tick, same pitch.
  layoutTrackTies(
    score,
    primaryTrack.bars,
    systems.map((sys) => ({ sys, notes: sys.notes, ties: sys.ties })),
    m,
  )
  visibleExtraTracks.forEach((em, ei) => {
    layoutTrackTies(
      score,
      em.bars,
      systems.map((sys) => {
        const lay = sys.extraMelodies[ei] as ExtraMelodySystemLayout
        return { sys, notes: lay.notes, ties: lay.ties }
      }),
      m,
    )
  })

  const pages: ScorePageLayout[] = []
  for (const sys of systems) {
    let p = pages[sys.page]
    if (!p) {
      p = { index: sys.page, height: 0, systems: [] }
      pages[sys.page] = p
    }
    p.systems.push(sys)
    p.height = (sys.indexInPage + 1) * finalSysH
  }
  const result: ScoreLayout = {
    width: widthNeeded,
    metrics: m,
    barsPerSystem: bps,
    systemsPerPage: perPage,
    melodyHidden: hidden,
    focusedTrackId,
    systemHeight: finalSysH,
    systems,
    pages,
    bars: allBars,
  }
  if (opts.tapPitchRange !== undefined) {
    result.tapPitchRange = { min: opts.tapPitchRange.min, max: opts.tapPitchRange.max }
  }
  return result
}

function layoutTrackTies(
  score: Score,
  trackBars: readonly ScoreNote[][],
  slices: readonly {
    sys: ScoreSystemLayout
    notes: ScoreNoteLayout[]
    ties: ScoreTieLayout[]
  }[],
  m: ScoreMetrics,
): void {
  const noteAt = new Map<string, { n: ScoreNoteLayout; slice: (typeof slices)[number] }>()
  for (const slice of slices) {
    for (const n of slice.notes) noteAt.set(`${n.bar}:${n.index}`, { n, slice })
  }
  for (const slice of slices) {
    for (const n of slice.notes) {
      if (!n.tied) continue
      const nx = nextNoteRefInBars(score, trackBars, n.bar, n.index)
      const to = nx ? noteAt.get(`${nx.bar}:${nx.index}`) : undefined
      const curNote = trackBars[n.bar]?.[n.index]
      const nextNote = nx ? trackBars[nx.bar]?.[nx.index] : undefined
      const curSound = curNote ? noteSoundingMidi(curNote, score.key, 0) : null
      const nextSound = nextNote ? noteSoundingMidi(nextNote, score.key, 0) : null
      if (!nx || !to || curSound === null || nextSound !== curSound) {
        n.tied = false
        continue
      }
      const above = !n.stemUp
      const dy = (above ? -1 : 1) * m.headRy * 1.5
      const from = { bar: n.bar, index: n.index }
      const toRef = { bar: nx.bar, index: nx.index }
      if (to.slice === slice) {
        slice.ties.push({
          from,
          to: toRef,
          x1: n.x + m.headRx,
          x2: to.n.x - m.headRx,
          y: n.y + dy,
          above,
        })
      } else {
        slice.ties.push({
          from,
          to: toRef,
          x1: n.x + m.headRx,
          x2: slice.sys.staff.right,
          y: n.y + dy,
          above,
          open: 'right',
        })
        to.slice.ties.push({
          from,
          to: toRef,
          x1: to.slice.sys.header.startX,
          x2: to.n.x - m.headRx,
          y: to.n.y + (above ? -1 : 1) * m.headRy * 1.5,
          above,
          open: 'left',
        })
      }
    }
  }
}

function layoutMelodyBar(
  notes: readonly ScoreNote[],
  accs: readonly (AccidentalKind | null)[],
  bar: ScoreBarLayout,
  phase: number,
  m: ScoreMetrics,
  bottomY: number,
  colX: (tick: number) => number,
): { items: ScoreNoteLayout[]; beams: ScoreBeamLayout<ScoreNoteLayout>[] } {
  const midY = bottomY - 2 * m.gap
  const starts = startTicks(notes)
  const items: ScoreNoteLayout[] = notes.map((n, i) => {
    const rest = n.p === null
    const sh = shape(n.d, rest)
    const step = n.p === null ? null : midiToStep(n.p)
    const y = step === null ? midY : bottomY - (step * m.gap) / 2
    const up = step === null ? true : step < 4
    const x = colX(starts[i] as number)
    const out: ScoreNoteLayout = {
      bar: bar.index,
      index: i,
      tick: starts[i] as number,
      absTick: bar.startTick + (starts[i] as number),
      d: n.d,
      rest,
      x,
      y,
      stemUp: up,
      stemX: up ? x + m.headRx : x - m.headRx,
      stemEndY: null,
      flags: sh.flags,
      dots: sh.dots,
      head: sh.head,
      restBase: sh.restBase,
      beamed: false,
      p: n.p,
      step,
      ledgers: step === null ? [] : ledgerSteps(step).map((s) => bottomY - (s * m.gap) / 2),
      tied: n.tie === true,
      lyric: n.lyric ?? [],
    }
    const dispAcc = accs[i] ?? null
    if (dispAcc !== null) {
      out.accidental = dispAcc
      out.accidentalX = x - m.headRx - m.gap * 0.55
    }
    if (sh.hasStem) {
      out.stemEndY = up ? Math.min(y - m.stemLen, midY) : Math.max(y + m.stemLen, midY)
    }
    return out
  })
  const beams: ScoreBeamLayout<ScoreNoteLayout>[] = []
  for (const grp of beamGroups(
    items.map((it) => ({ tick: it.tick, d: it.d, rest: it.rest })),
    phase,
  )) {
    const members = grp.map((i) => items[i] as ScoreNoteLayout)
    const mean = members.reduce((s, it) => s + (it.step ?? 4), 0) / members.length
    const up = mean < 4
    for (const it of members) {
      it.stemUp = up
      it.stemX = up ? it.x + m.headRx : it.x - m.headRx
    }
    beams.push(applyBeam(members, up, m, m.stemLen, midY))
  }
  return { items, beams }
}

function layoutBar(
  score: Score,
  sys: ScoreSystemLayout,
  m: ScoreMetrics,
  bottomY: number,
  primaryTrack: MelodyTrack,
  extraTracks: readonly MelodyTrack[],
  slotStep: number,
): void {
  const fullCap = barCapacity(score.timeSig)
  for (const bar of sys.bars) {
    const colX = (tick: number) => bar.innerX + m.headInset + barTickX(bar, tick)
    // Beat grid: a pickup bar is the end of a full bar, so shift its beats.
    const phase = bar.isPickup ? (fullCap - bar.ticks) % BEAT_TICKS : 0
    const primaryNotes = primaryTrack.bars[bar.index] ?? []
    const primaryAccs = displayAccidentals(
      primaryNotes,
      score.key,
      tiedInMidiOf(score, primaryTrack.bars, bar.index),
    )
    const primary = layoutMelodyBar(primaryNotes, primaryAccs, bar, phase, m, bottomY, colX)
    sys.beams.push(...primary.beams)
    for (const it of primary.items) {
      sys.notes.push(it)
      it.lyric.forEach((text, verse) => {
        const lane = sys.lyricLanes[verse]
        if (text && lane) {
          sys.lyrics.push({ verse, text, x: it.x, y: lane.y, bar: bar.index, index: it.index })
        }
      })
    }

    extraTracks.forEach((em, ei) => {
      const emLay = sys.extraMelodies[ei]
      if (!emLay) return
      const barNotes = em.bars[bar.index] ?? []
      const emAccs = displayAccidentals(
        barNotes,
        score.key,
        tiedInMidiOf(score, em.bars, bar.index),
      )
      const res = layoutMelodyBar(barNotes, emAccs, bar, phase, m, emLay.staff.bottomY, colX)
      emLay.notes.push(...res.items)
      emLay.beams.push(...res.beams)
      const used = ticksUsed(barNotes)
      const firstSlot = Math.ceil(used / slotStep) * slotStep
      for (let t = firstSlot; t < bar.ticks; t += slotStep) {
        emLay.slots.push({
          bar: bar.index,
          tick: t,
          absTick: bar.startTick + t,
          x: colX(t),
        })
      }
    })

    score.rhythm.forEach((row, ri) => {
      const rl = sys.rhythmRows[ri]
      if (!rl) return
      const hits: RhythmHit[] = row.bars[bar.index] ?? []
      const hs = startTicks(hits)
      const hitItems: ScoreHitLayout[] = hits.map((h, i) => {
        const rest = h.rest === true
        const sh = shape(h.d, rest)
        const x = colX(hs[i] as number)
        const out: ScoreHitLayout = {
          bar: bar.index,
          index: i,
          tick: hs[i] as number,
          absTick: bar.startTick + (hs[i] as number),
          d: h.d,
          rest,
          x,
          y: rl.headY,
          stemUp: true,
          stemX: x + m.headRx,
          stemEndY: sh.hasStem ? rl.headY - m.rhythmStemLen : null,
          flags: sh.flags,
          dots: sh.dots,
          head: sh.head,
          restBase: sh.restBase,
          beamed: false,
          rowId: row.id,
          syllableY: rl.top + rl.height * 0.93,
        }
        if (h.syllable) out.syllable = h.syllable
        return out
      })
      for (const grp of beamGroups(
        hitItems.map((it) => ({ tick: it.tick, d: it.d, rest: it.rest })),
        phase,
      )) {
        sys.hitBeams.push(
          applyBeam(
            grp.map((i) => hitItems[i] as ScoreHitLayout),
            true,
            m,
            m.rhythmStemLen,
          ),
        )
      }
      sys.hits.push(...hitItems)
    })
  }
}

// ---- hit testing ----

export interface ScoreTarget {
  bar: number
  /** Nearest tick column under the pointer, inside the bar. */
  tick: number
  /** Insertion index among the bar's notes (matches `insertScoreNoteAtTick`). */
  index: number
  /** Written pitch for the pointer height (naturals, clamped to A3..G5). */
  midi: number
  step: number
}

function barAtX(sys: ScoreSystemLayout, x: number): ScoreBarLayout | null {
  let bar = sys.bars[0]
  if (!bar) return null
  for (const b of sys.bars) if (x >= b.x) bar = b
  return bar
}

const tickIn = (bar: ScoreBarLayout, x: number, m: ScoreMetrics) =>
  barXTick(bar, x - bar.innerX - m.headInset)

/** Map a page-local point to a bar, nearest tick column, insertion index and snapped pitch. */
export function locateInSystem(
  layout: ScoreLayout,
  system: number,
  x: number,
  y: number,
  trackId?: string,
): ScoreTarget | null {
  const sys = layout.systems[system]
  const bar = sys ? barAtX(sys, x) : null
  if (!sys || !bar) return null
  const extra = trackId ? sys.extraMelodies.find((em) => em.id === trackId) : undefined
  const notes = extra ? extra.notes : sys.notes
  const bottomLineY = extra ? extra.staff.bottomY : sys.staff.bottomY
  const tick = tickIn(bar, x, layout.metrics)
  const index = notes.filter((n) => n.bar === bar.index && n.tick < tick).length
  const geom: StaffGeometry = { bottomLineY, lineGap: layout.metrics.gap }
  const range = layout.tapPitchRange ?? { min: MIN_PITCH, max: MAX_PITCH }
  const midi = yToMidi(y, geom, range)
  return { bar: bar.index, tick, index, midi, step: midiToStep(midi) as number }
}

/** The system under a page-local y on a page, or null (below the last system of the page). */
export function systemAtY(layout: ScoreLayout, page: number, y: number): ScoreSystemLayout | null {
  const p = layout.pages[page]
  if (!p || y < 0) return null
  return p.systems[Math.floor(y / layout.systemHeight)] ?? null
}

export type ScoreHit =
  | { kind: 'note'; system: number; bar: number; index: number; trackId?: string }
  | { kind: 'rhythm'; system: number; row: string; bar: number; tick: number; index?: number }
  | { kind: 'lyric'; system: number; verse: number; bar: number; index: number }
  | {
      kind: 'staff-position'
      system: number
      bar: number
      tick: number
      index: number
      pitch: number
      step: number
      trackId?: string
    }
  | { kind: 'empty'; system: number | null }

/** What is under a page-local point: a note, a rhythm row slot/hit, a lyric lane slot, an empty staff position. */
export function hitTestScore(layout: ScoreLayout, page: number, x: number, y: number): ScoreHit {
  const sys = systemAtY(layout, page, y)
  if (!sys) return { kind: 'empty', system: null }
  const m = layout.metrics
  const last = sys.bars[sys.bars.length - 1]
  if (!last || x < sys.header.startX || x > last.x + last.width) {
    return { kind: 'empty', system: sys.index }
  }
  const primaryTrackId =
    layout.focusedTrackId && layout.focusedTrackId !== 'melody' ? layout.focusedTrackId : undefined
  const bar = barAtX(sys, x) as ScoreBarLayout
  let best: ScoreNoteLayout | null = null
  let bestTrackId: string | undefined
  let bestD = m.gap * 0.95
  for (const n of sys.notes) {
    const d = Math.hypot(n.x - x, n.y - y)
    if (d <= bestD) {
      best = n
      bestTrackId = primaryTrackId
      bestD = d
    }
  }
  for (const em of sys.extraMelodies) {
    for (const n of em.notes) {
      const d = Math.hypot(n.x - x, n.y - y)
      if (d <= bestD) {
        best = n
        bestTrackId = em.id
        bestD = d
      }
    }
  }
  if (best) {
    const hit: ScoreHit = { kind: 'note', system: sys.index, bar: best.bar, index: best.index }
    if (bestTrackId) hit.trackId = bestTrackId
    return hit
  }
  const tick = tickIn(bar, x, m)
  if (y < sys.staff.zoneBottom) {
    const t = locateInSystem(layout, sys.index, x, y) as ScoreTarget
    const hit: ScoreHit = {
      kind: 'staff-position',
      system: sys.index,
      bar: t.bar,
      tick: t.tick,
      index: t.index,
      pitch: t.midi,
      step: t.step,
    }
    if (primaryTrackId) hit.trackId = primaryTrackId
    return hit
  }
  for (const lane of sys.lyricLanes) {
    if (Math.abs(y - lane.y) <= m.lyricLaneH / 2) {
      let near: ScoreNoteLayout | null = null
      for (const n of sys.notes) {
        if (n.rest) continue
        if (!near || Math.abs(n.x - x) < Math.abs(near.x - x)) near = n
      }
      return near
        ? { kind: 'lyric', system: sys.index, verse: lane.verse, bar: near.bar, index: near.index }
        : { kind: 'empty', system: sys.index }
    }
  }
  for (const em of sys.extraMelodies) {
    if (y >= em.staff.topY - m.topPad && y < em.staff.zoneBottom) {
      const t = locateInSystem(layout, sys.index, x, y, em.id) as ScoreTarget
      return {
        kind: 'staff-position',
        system: sys.index,
        trackId: em.id,
        bar: t.bar,
        tick: t.tick,
        index: t.index,
        pitch: t.midi,
        step: t.step,
      }
    }
  }
  for (const row of sys.rhythmRows) {
    if (y >= row.top && y < row.top + row.height) {
      const onHit = sys.hits.find(
        (h) =>
          h.rowId === row.rowId && h.bar === bar.index && tick >= h.tick && tick < h.tick + h.d,
      )
      const res: ScoreHit = {
        kind: 'rhythm',
        system: sys.index,
        row: row.rowId,
        bar: bar.index,
        tick,
      }
      if (onHit) res.index = onHit.index
      return res
    }
  }
  return { kind: 'empty', system: sys.index }
}
