import { type PieceKind, rowCount } from '../music/build'
import type { LevelId } from '../music/levels'
import { LEVELS } from '../music/levels'
import type { Note } from '../music/note'
import { capacity, MAX_ROWS, MEASURES_PER_ROW, type Piece } from '../music/piece'
import { midiToStep, type StaffGeometry, stemUp, yToMidi } from '../music/staff'
import { beamPairs } from './beams'
import {
  bottomLineY,
  CLEF_W,
  END_PAD,
  GAP,
  MEASURE_PAD,
  SIDE_PAD,
  SIG_W,
  SYSTEM_H,
  TICK_W,
} from './metrics'

export interface NoteLayout {
  id: string
  midi: number | null
  ticks: number
  measure: number
  /** Position inside the measure's note list. */
  index: number
  /** Start tick inside the measure. */
  tick: number
  x: number
  /** Centre y of the notehead (rests: the middle line). */
  y: number
  step: number | null
  stemUp: boolean
  beamed: boolean
}

export interface MeasureLayout {
  index: number
  system: number
  x: number
  width: number
  innerX: number
  innerWidth: number
  /** Width of one tick. */
  unit: number
  cap: number
  used: number
  items: NoteLayout[]
  /** Last measure of the row that carries the final double barline. */
  isLast: boolean
  /** Barlines and note sockets exist only once the time signature is placed. */
  barlines: boolean
}

export interface SystemLayout {
  index: number
  y: number
  bottomY: number
  first: number
  count: number
  /** This strip has its clef (otherwise a ghost socket is drawn there). */
  clef: boolean
  /** The time-signature tile is in place (first strip only). */
  sig: boolean
  /** First strip: the slot after the clef is where the time-signature tile snaps. */
  sigSlot: boolean
  /** Final double barline at the end of this strip. */
  end: boolean
  /** x where the first measure starts. */
  startX: number
}

export interface BeamLayout {
  a: NoteLayout
  b: NoteLayout
  up: boolean
}

export interface StaffLayout {
  width: number
  height: number
  systems: SystemLayout[]
  measures: MeasureLayout[]
  beams: BeamLayout[]
  /** The next (empty) strip socket, shown while fewer than MAX_ROWS strips exist. */
  ghostRow: { index: number; y: number; bottomY: number } | null
}

/** Head position inside its slot: eighths sit mid-tick, longer notes mid-first-beat. */
export function headOffsetTicks(ticks: number): number {
  return Math.min(ticks, 2) / 2
}

/** Width at which a strip of 4 measures just fits at scale 1. */
export function neededWidth(piece: Piece): number {
  const minMeasure = capacity(piece) * TICK_W + MEASURE_PAD * 2
  return SIDE_PAD * 2 + CLEF_W + SIG_W + END_PAD + MEASURES_PER_ROW * minMeasure
}

/** Height of the slim hint shown for the next strip once one strip exists. */
export const GHOST_H = 64

/** Lay out the built strips (4 measures each) plus the ghost socket of the next strip. Pure. */
export function layoutStaff(piece: Piece, width: number): StaffLayout {
  const cap = capacity(piece)
  const rows = rowCount(piece)
  const header = CLEF_W + SIG_W
  const avail = Math.max(neededWidth(piece), width)
  const measureW = (avail - SIDE_PAD * 2 - header - END_PAD) / MEASURES_PER_ROW

  const systems: SystemLayout[] = []
  const measures: MeasureLayout[] = []
  const beams: BeamLayout[] = []

  for (let s = 0; s < rows; s++) {
    const first = s * MEASURES_PER_ROW
    systems.push({
      index: s,
      y: s * SYSTEM_H,
      bottomY: bottomLineY(s),
      first,
      count: MEASURES_PER_ROW,
      clef: !!piece.build.clefs[s],
      sig: piece.build.sig && s === 0,
      sigSlot: s === 0,
      end: piece.build.end && s === rows - 1,
      startX: SIDE_PAD + header,
    })
    for (let k = 0; k < MEASURES_PER_ROW; k++) {
      const mi = first + k
      const notes = (piece.measures[mi] ?? []) as Note[]
      const x = SIDE_PAD + header + k * measureW
      const innerX = x + MEASURE_PAD
      const innerWidth = measureW - MEASURE_PAD * 2
      const unit = innerWidth / cap
      const pairs = beamPairs(notes)
      const pairOf = new Map<string, string>()
      for (const [a, b] of pairs) {
        pairOf.set(a, b)
        pairOf.set(b, a)
      }
      const stepOf = (id: string): number | null => {
        const note = notes.find((q) => q.id === id)
        return note && note.midi !== null ? midiToStep(note.midi) : null
      }
      const items: NoteLayout[] = []
      let tick = 0
      notes.forEach((note, index) => {
        const step = note.midi === null ? null : midiToStep(note.midi)
        let up = step === null ? true : stemUp(step)
        const partner = pairOf.get(note.id)
        if (partner) {
          const sa = step ?? 4
          const sb = stepOf(partner) ?? 4
          up = stemUp((sa + sb) / 2)
        }
        const bottom = bottomLineY(s)
        items.push({
          id: note.id,
          midi: note.midi,
          ticks: note.ticks,
          measure: mi,
          index,
          tick,
          x: innerX + (tick + headOffsetTicks(note.ticks)) * unit,
          y: step === null ? bottom - 4 * (GAP / 2) : bottom - (step * GAP) / 2,
          step,
          stemUp: up,
          beamed: partner !== undefined,
        })
        tick += note.ticks
      })
      for (const [a, b] of pairs) {
        const na = items.find((i) => i.id === a)
        const nb = items.find((i) => i.id === b)
        if (na && nb) beams.push({ a: na, b: nb, up: na.stemUp })
      }
      measures.push({
        index: mi,
        system: s,
        x,
        width: measureW,
        innerX,
        innerWidth,
        unit,
        cap,
        used: tick,
        items,
        isLast: k === MEASURES_PER_ROW - 1,
        barlines: piece.build.sig,
      })
    }
  }
  const ghostRow =
    rows < MAX_ROWS ? { index: rows, y: rows * SYSTEM_H, bottomY: bottomLineY(rows) } : null
  return {
    width: avail,
    height: rows * SYSTEM_H + (ghostRow ? (rows === 0 ? SYSTEM_H : GHOST_H) : 0),
    systems,
    measures,
    beams,
    ghostRow,
  }
}

export interface DropTarget {
  measure: number
  /** Insertion index inside the measure (counted without `excludeId`). */
  index: number
  /** Tick where a note inserted here would start. */
  startTick: number
  /** Snapped natural pitch for the pointer height. */
  midi: number
  system: number
  /** Ticks already used in the measure (without `excludeId`). */
  used: number
}

/**
 * Map a point in layout coordinates to a measure, insertion index and snapped pitch.
 * `excludeId` leaves a note out (the one being dragged).
 */
export function locate(
  layout: StaffLayout,
  x: number,
  y: number,
  level: LevelId,
  excludeId?: string,
): DropTarget | null {
  if (layout.systems.length === 0) return null
  const sIdx = Math.max(0, Math.min(layout.systems.length - 1, Math.floor(y / SYSTEM_H)))
  const system = layout.systems[sIdx] as SystemLayout
  const inRow = layout.measures.filter((m) => m.system === sIdx)
  if (inRow.length === 0) return null
  let target = inRow[0] as MeasureLayout
  for (const m of inRow) {
    if (x >= m.x) target = m
  }
  const items = target.items.filter((i) => i.id !== excludeId)
  let index = 0
  let startTick = 0
  for (const it of items) {
    if (it.x < x) {
      index += 1
      startTick += it.ticks
    }
  }
  const geom: StaffGeometry = { bottomLineY: system.bottomY, lineGap: GAP }
  return {
    measure: target.index,
    index,
    startTick,
    midi: yToMidi(y, geom, LEVELS[level].range),
    system: sIdx,
    used: items.reduce((sum, i) => sum + i.ticks, 0),
  }
}

/** x of the left edge where a note inserted at `startTick` would begin. */
export function insertionX(m: MeasureLayout, startTick: number): number {
  return m.innerX + startTick * m.unit
}

export const MIN_SCALE = 0.45

/** Index of the strip (or of the ghost strip socket) under layout-y, clamped to what exists. */
export function systemAt(layout: StaffLayout, y: number): number {
  const count = layout.systems.length + (layout.ghostRow ? 1 : 0)
  return Math.max(0, Math.min(count - 1, Math.floor(y / SYSTEM_H)))
}

/**
 * Choose how much to shrink the staff: first to fit the width (a strip is always 4 measures), then to
 * fit `height` (Infinity = no limit). The staff is laid out on a "logical" canvas of `width / scale`.
 */
export function fitStaff(
  piece: Piece,
  width: number,
  height: number,
): { scale: number; layout: StaffLayout } {
  let scale = Math.max(MIN_SCALE, Math.min(1, width / neededWidth(piece)))
  let layout = layoutStaff(piece, width / scale)
  if (layout.height * scale > height) {
    scale = Math.max(MIN_SCALE, Math.min(scale, height / layout.height))
    layout = layoutStaff(piece, width / scale)
  }
  return { scale, layout }
}

/** The note or rest whose head is nearest to the point and within `radius` (layout px), or null. */
export function hitNote(
  layout: StaffLayout,
  x: number,
  y: number,
  radius: number,
): NoteLayout | null {
  let best: NoteLayout | null = null
  let bestD = radius
  for (const m of layout.measures) {
    for (const n of m.items) {
      const d = Math.hypot(n.x - x, n.y - y)
      if (d <= bestD) {
        best = n
        bestD = d
      }
    }
  }
  return best
}

export interface PieceHit {
  piece: PieceKind
  row: number
}

/**
 * Which placed building piece (if any) is under a point: the strip's left handle (last strip only),
 * a clef, the time signature, or the final barline. Pure; used for select / drag-out.
 */
export function pieceHit(layout: StaffLayout, x: number, y: number): PieceHit | null {
  const s = Math.floor(y / SYSTEM_H)
  const sys = layout.systems[s]
  if (!sys) return null
  const clefX0 = SIDE_PAD
  const sigX0 = SIDE_PAD + CLEF_W
  if (x < SIDE_PAD && s === layout.systems.length - 1) return { piece: 'row', row: s }
  if (sys.clef && x >= clefX0 && x < sigX0) return { piece: 'clef', row: s }
  if (sys.sig && x >= sigX0 && x < sigX0 + SIG_W) return { piece: 'sig', row: s }
  if (sys.end) {
    const last = layout.measures.filter((m) => m.system === s).at(-1)
    if (last && x >= last.x + last.width - 6) return { piece: 'end', row: s }
  }
  return null
}
