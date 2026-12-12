import type { Score } from '@vonhac/contracts'
import {
  capacityOf,
  insertScoreNote,
  insertScoreNoteAtTick,
  soundingMidi,
  startTicks,
  ticksUsed,
} from '@vonhac/core'
import { apply, emitFx, getEditor, toolTicks } from '@/entities/score'
import { audio } from '@/shared/audio'

/** Placing melody notes: tap a staff position, drop a value from the dock, or type a solfège digit. */

/** Short preview of a written pitch with the score's key and transpose (never longer than ~1 s). */
export function hearWritten(p: number | null, d = 4): void {
  if (p === null) return
  const s = getEditor().score
  const midi = soundingMidi(p, s.key, s.transpose)
  void audio.unlock()
  const dur = Math.max(0.3, Math.min(1, (d * 60) / s.bpm / 4))
  audio.noteWith(s.melody.instrument, midi, audio.now() + 0.005, dur)
}

/** Where a note tapped at `tick` of `bar` really lands: after every note that starts before it. */
export function landingTick(s: Score, bar: number, tick: number): { index: number; tick: number } {
  const notes = s.melody.bars[bar] ?? []
  const starts = startTicks(notes)
  let index = 0
  let at = 0
  starts.forEach((st, i) => {
    if (st < tick) {
      index = i + 1
      at = st + (notes[i]?.d ?? 0)
    }
  })
  return { index, tick: at }
}

/** Place the dock's value at a staff position (pitch from the height). Returns success. */
export function placeAt(bar: number, tick: number, pitch: number): boolean {
  const { score, tool } = getEditor()
  const d = toolTicks(tool)
  const p = tool.rest ? null : pitch
  const { index } = landingTick(score, bar, tick)
  const ok = apply(insertScoreNoteAtTick(score, bar, tick, { p, d }), {
    bar,
    select: { kind: 'note', bar, index },
  })
  if (ok) {
    hearWritten(p, d)
    emitFx({ kind: 'placed', bar, index })
  }
  return ok
}

/**
 * Keyboard entry: put a note right after the selected one (or after the last note of the song),
 * moving on to the next bar when that bar is full.
 */
export function placeNext(pitch: number | null): boolean {
  const { score, tool, selection } = getEditor()
  const d = toolTicks(tool)
  let bar: number
  let index: number
  if (selection?.kind === 'note') {
    bar = selection.bar
    index = selection.index + 1
  } else {
    bar = 0
    for (let b = score.melody.bars.length - 1; b >= 0; b--) {
      if ((score.melody.bars[b] ?? []).length > 0) {
        bar = b
        break
      }
    }
    index = (score.melody.bars[bar] ?? []).length
  }
  const notes = score.melody.bars[bar] ?? []
  if (ticksUsed(notes) + d > capacityOf(score, bar) && index >= notes.length) {
    if (bar + 1 < score.melody.bars.length) {
      bar += 1
      index = 0
    }
  }
  const p = tool.rest ? null : pitch
  const ok = apply(insertScoreNote(score, bar, index, { p, d }), {
    bar,
    select: { kind: 'note', bar, index },
  })
  if (ok) {
    hearWritten(p, d)
    emitFx({ kind: 'placed', bar, index })
  }
  return ok
}
