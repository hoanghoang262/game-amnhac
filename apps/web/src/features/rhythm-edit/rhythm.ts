import type { PercId } from '@vonhac/contracts'
import {
  addRhythmRow,
  capacityOf,
  clearRhythmHit,
  removeRhythmRow,
  rhythmSyllable,
  rowHasSyllables,
  setRhythmHit,
  setRowInstrument,
  setRowSyllables,
  startTicks,
} from '@vonhac/core'
import { apply, commit, emitFx, getEditor, toolTicks } from '@/entities/score'
import { previewPerc } from '@/shared/audio'

/** Rhythm rows: tap a beat slot to put the dock's value there (tap a hit again to take it away). */

/** Grid a value snaps to: beats for quarters and longer, its own length for shorter values. */
export function snapGrid(d: number): number {
  if (d >= 4) return 4
  return d === 3 ? 1 : d
}

/** The tick a tap at `tick` puts a value of `d` on (snapped, kept inside the bar). */
export function snapTick(cap: number, tick: number, d: number): number {
  const g = snapGrid(d)
  let t = Math.floor(tick / g) * g
  if (t + d > cap) t = Math.max(0, cap - d)
  return t
}

export function tapRhythm(rowId: string, bar: number, tick: number): boolean {
  const { score, tool } = getEditor()
  const row = score.rhythm.find((r) => r.id === rowId)
  if (!row) return false
  const hits = row.bars[bar] ?? []
  const starts = startTicks(hits)
  // a tap toggles: on a hit it takes the hit away, on a rest it writes a hit (never another
  // rest, even with the rest tool picked); past the written beats it writes the tool's value
  const under = hits.findIndex(
    (h, i) => tick >= (starts[i] as number) && tick < (starts[i] as number) + h.d,
  )
  if (under >= 0 && !hits[under]?.rest) {
    return apply(clearRhythmHit(score, rowId, bar, starts[under] as number), { bar, select: null })
  }
  const d = toolTicks(tool)
  const t = snapTick(capacityOf(score, bar), tick, d)
  const rest = tool.rest && under < 0
  const hit = rowHasSyllables(score, rowId)
    ? { d, ...(rest ? { rest: true as const } : {}), syllable: rhythmSyllable(d, rest) }
    : { d, ...(rest ? { rest: true as const } : {}) }
  const r = setRhythmHit(score, rowId, bar, t, hit)
  if (!apply(r, { bar, select: null })) return false
  if (!rest) previewPerc(row.instrument)
  const nextHits = r.ok ? (r.score.rhythm.find((x) => x.id === rowId)?.bars[bar] ?? []) : []
  const index = startTicks(nextHits).indexOf(t)
  emitFx({ kind: 'placed', bar, index, row: rowId })
  return true
}

export function addRow(instrument: PercId): boolean {
  previewPerc(instrument)
  return apply(addRhythmRow(getEditor().score, instrument))
}

export function removeRow(rowId: string): boolean {
  return apply(removeRhythmRow(getEditor().score, rowId))
}

export function setInstrument(rowId: string, instrument: PercId): boolean {
  previewPerc(instrument)
  return apply(setRowInstrument(getEditor().score, rowId, instrument))
}

export function toggleSyllables(rowId: string): void {
  const s = getEditor().score
  commit(setRowSyllables(s, rowId, !rowHasSyllables(s, rowId)))
}
