import type { MelodyInstrument, Score } from '@vonhac/contracts'
import {
  capacityOf,
  insertNoteOnTrack,
  melodyTrackBars,
  placeNoteOnTrack,
  soundingMidi,
  startTicks,
  ticksUsed,
} from '@vonhac/core'
import { apply, emitFx, getEditor, setActiveMelody, toolTicks } from '@/entities/score'
import { audio } from '@/shared/audio'

/** Placing melody notes: tap a staff position, drop a value from the toolbox, or type a solfège digit. */

function trackInstrument(s: Score, trackId: string): MelodyInstrument {
  if (trackId === 'melody') return s.melody.instrument
  return s.extraMelodies.find((m) => m.id === trackId)?.instrument ?? s.melody.instrument
}

/** Short preview of a written pitch with the score's key and transpose (never longer than ~1 s). */
export function hearWritten(p: number | null, d = 4, trackId?: string): void {
  if (p === null) return
  const { score, activeMelodyId } = getEditor()
  const tid = trackId ?? activeMelodyId
  const midi = soundingMidi(p, score.key, score.transpose)
  void audio.unlock()
  const dur = Math.max(0.3, Math.min(1, (d * 60) / score.bpm / 4))
  audio.noteWith(trackInstrument(score, tid), midi, audio.now() + 0.005, dur)
}

/** Where a note tapped at `tick` of `bar` really lands: after every note that starts before it. */
export function landingTick(
  s: Score,
  bar: number,
  tick: number,
  trackId = 'melody',
): { index: number; tick: number } {
  const notes = melodyTrackBars(s, trackId)?.[bar] ?? []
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

/** Place the active tool's value at a staff position (pitch from the height). Returns success. */
export function placeAt(bar: number, tick: number, pitch: number, trackId?: string): boolean {
  const { score, tool, activeMelodyId } = getEditor()
  const tid = trackId ?? activeMelodyId
  const d = toolTicks(tool)
  const p = tool.rest ? null : pitch
  const { index } = landingTick(score, bar, tick, tid)
  const sel =
    tid === 'melody'
      ? { kind: 'note' as const, bar, index }
      : { kind: 'note' as const, bar, index, trackId: tid }
  const ok = apply(placeNoteOnTrack(score, tid, bar, tick, { p, d }), {
    bar,
    select: sel,
    activeMelodyId: tid,
  })
  if (ok) {
    setActiveMelody(tid)
    hearWritten(p, d, tid)
    emitFx({ kind: 'placed', bar, index, ...(tid !== 'melody' ? { trackId: tid } : {}) })
  }
  return ok
}

/**
 * Keyboard entry: put a note right after the selected one (or after the last note of the active
 * melody track), moving on to the next bar when that bar is full.
 */
export function placeNext(pitch: number | null, trackId?: string): boolean {
  const { score, tool, selection, activeMelodyId } = getEditor()
  const tid =
    trackId ?? (selection?.kind === 'note' ? (selection.trackId ?? 'melody') : activeMelodyId)
  const bars = melodyTrackBars(score, tid) ?? score.melody.bars
  const d = toolTicks(tool)
  let bar: number
  let index: number
  if (selection?.kind === 'note' && (selection.trackId ?? 'melody') === tid) {
    bar = selection.bar
    index = selection.index + 1
  } else {
    bar = 0
    for (let b = bars.length - 1; b >= 0; b--) {
      if ((bars[b] ?? []).length > 0) {
        bar = b
        break
      }
    }
    index = (bars[bar] ?? []).length
  }
  const notes = bars[bar] ?? []
  if (ticksUsed(notes) + d > capacityOf(score, bar) && index >= notes.length) {
    if (bar + 1 < bars.length) {
      bar += 1
      index = 0
    }
  }
  const p = tool.rest ? null : pitch
  const sel =
    tid === 'melody'
      ? { kind: 'note' as const, bar, index }
      : { kind: 'note' as const, bar, index, trackId: tid }
  const ok = apply(insertNoteOnTrack(score, tid, bar, index, { p, d }), {
    bar,
    select: sel,
    activeMelodyId: tid,
  })
  if (ok) {
    hearWritten(p, d, tid)
    emitFx({ kind: 'placed', bar, index, ...(tid !== 'melody' ? { trackId: tid } : {}) })
  }
  return ok
}
