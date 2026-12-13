import { isWrittenPitch, MAX_PITCH, MIN_PITCH } from '@vonhac/contracts'
import {
  addBar,
  barCount,
  capacityOf,
  insertNoteOnTrack,
  isNatural,
  melodyTrackBars,
  ticksUsed,
} from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { commit, emitFx, getEditor, REFUSAL_TEXT, showStaff, toolTicks } from '@/entities/score'
import { showToast } from '@/shared/lib/toast'

/**
 * Piano-to-Score REC mode: when armed, pressing piano keys writes notes directly into the
 * active melodic track using the active rhythmic tool (`base`, `dot`), automatically advancing bars
 * and appending new bars (up to `MAX_SCORE_BARS`) when the end is reached.
 */

export interface RecordedSlot {
  bar: number
  index: number
  trackId?: string
}

let recording = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function getRecording(): boolean {
  return recording
}

export function subscribeRecording(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setRecording(next: boolean): void {
  if (recording === next) return
  recording = next
  emit()
}

export function toggleRecording(): boolean {
  setRecording(!recording)
  return recording
}

export function useRecording(): boolean {
  return useSyncExternalStore(subscribeRecording, getRecording, getRecording)
}

/**
 * Map any played piano MIDI key into a valid written natural pitch (`A3..G5`).
 * Keys outside the treble staff range are folded by octaves; accidentals snap to the nearest
 * lower natural so young learners can keep recording smoothly without dead keys.
 */
export function normalizeRecordedPitch(midi: number): number | null {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) return null
  let p = midi
  while (p < MIN_PITCH) p += 12
  while (p > MAX_PITCH) p -= 12
  if (!isNatural(p)) p -= 1
  return isWrittenPitch(p) ? p : null
}

/**
 * Record a piano MIDI note into the active melody track when REC mode is active.
 * Starts looking at the selected bar (or the first bar with room), appends a new bar via `addBar`
 * if the last bar is full (up to `MAX_SCORE_BARS`), commits as a single undo step, and updates
 * selection to the newly inserted note.
 */
export function recordMidiNote(midi: number): RecordedSlot | null {
  if (!recording) return null
  const pitch = normalizeRecordedPitch(midi)
  if (pitch === null) return null

  const { score, tool, selection, activeMelodyId } = getEditor()
  const trackId = activeMelodyId || 'melody'
  const d = toolTicks(tool)
  const total = barCount(score)

  const sameTrackSelection =
    selection?.kind === 'note' && (selection.trackId ?? 'melody') === trackId
  const startBar = sameTrackSelection ? Math.max(0, Math.min(selection.bar, total - 1)) : 0

  let working = score
  let targetBar = -1
  let targetIndex = 0
  const trackBars = melodyTrackBars(working, trackId) ?? working.melody.bars

  for (let b = startBar; b < total; b++) {
    const notes = trackBars[b] ?? []
    if (ticksUsed(notes) + d <= capacityOf(working, b)) {
      targetBar = b
      if (sameTrackSelection && selection.bar === b) {
        targetIndex = Math.min(selection.index + 1, notes.length)
      } else {
        targetIndex = notes.length
      }
      break
    }
  }

  if (targetBar === -1) {
    const added = addBar(working)
    if (!added.ok) {
      emitFx({ kind: 'refused', bar: total - 1, reason: added.reason })
      const text = REFUSAL_TEXT[added.reason]
      if (text) showToast(text, 1800)
      return null
    }
    working = added.score
    targetBar = barCount(working) - 1
    targetIndex = 0
  }

  const inserted = insertNoteOnTrack(working, trackId, targetBar, targetIndex, { p: pitch, d })
  if (!inserted.ok) {
    emitFx({ kind: 'refused', bar: targetBar, reason: inserted.reason })
    const text = REFUSAL_TEXT[inserted.reason]
    if (text) showToast(text, 1800)
    return null
  }

  showStaff()
  const sel =
    trackId === 'melody'
      ? { kind: 'note' as const, bar: targetBar, index: targetIndex }
      : { kind: 'note' as const, bar: targetBar, index: targetIndex, trackId }
  commit(inserted.score, { select: sel, activeMelodyId: trackId })
  emitFx({
    kind: 'placed',
    bar: targetBar,
    index: targetIndex,
    ...(trackId !== 'melody' ? { trackId } : {}),
  })
  return trackId === 'melody'
    ? { bar: targetBar, index: targetIndex }
    : { bar: targetBar, index: targetIndex, trackId }
}
