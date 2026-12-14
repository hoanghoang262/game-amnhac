import { MAX_WRITTEN_PITCH, MIN_WRITTEN_PITCH } from '@vonhac/contracts'
import { barCount, melodyTrackBars, spellMidi, stepInsertNote } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { commit, emitFx, getEditor, REFUSAL_TEXT, showStaff, toolTicks } from '@/entities/score'
import { showToast } from '@/shared/lib/toast'

/**
 * Piano-to-Score REC mode: when armed, pressing piano keys writes notes directly into the
 * active melodic track using the active rhythmic tool (`base`, `dot`), spelling chromatic pitches
 * across the full `48..84` (`C3..C6`) range via `spellMidi(midi, score.key)` and auto-splitting
 * / auto-appending bars via `stepInsertNote` (up to `MAX_SCORE_BARS`).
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
 * Normalize any played piano MIDI key into the full chromatic V9 written range (`48..84`, `C3..C6`).
 * Keys outside `48..84` are folded by octaves; chromatic black keys are preserved for `spellMidi`.
 */
export function normalizeRecordedPitch(midi: number): number | null {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) return null
  let p = midi
  while (p < MIN_WRITTEN_PITCH) p += 12
  while (p > MAX_WRITTEN_PITCH) p -= 12
  return p
}

/**
 * Record a piano MIDI note into the active melody track when REC mode is active.
 * Spells chromatic pitches with `spellMidi(midi, score.key)` and step-inserts via `stepInsertNote`
 * (automatically splitting across barlines with ties and appending bars up to `MAX_SCORE_BARS`),
 * committing as a single undo step and advancing selection to the newly inserted note.
 */
export function recordMidiNote(midi: number): RecordedSlot | null {
  if (!recording) return null
  const normMidi = normalizeRecordedPitch(midi)
  if (normMidi === null) return null

  const { score, tool, selection, activeMelodyId } = getEditor()
  const spelled = spellMidi(normMidi, score.key)
  if (!spelled) return null

  const trackId = activeMelodyId || 'melody'
  const d = toolTicks(tool)
  const total = barCount(score)

  const sameTrackSelection =
    selection?.kind === 'note' && (selection.trackId ?? 'melody') === trackId
  const startBar = sameTrackSelection ? Math.max(0, Math.min(selection.bar, total - 1)) : 0

  const beforeBars = melodyTrackBars(score, trackId) ?? score.melody.bars
  const res = stepInsertNote(
    score,
    trackId,
    { p: spelled.p, d, ...(spelled.acc ? { acc: spelled.acc } : {}) },
    startBar,
  )
  if (!res.ok) {
    emitFx({ kind: 'refused', bar: Math.max(0, total - 1), reason: res.reason })
    const text = REFUSAL_TEXT[res.reason]
    if (text) showToast(text, 1800)
    return null
  }

  const afterBars = melodyTrackBars(res.score, trackId) ?? res.score.melody.bars
  let targetBar = startBar
  let targetIndex = 0
  for (let b = afterBars.length - 1; b >= 0; b--) {
    const afterLen = afterBars[b]?.length ?? 0
    const beforeLen = beforeBars[b]?.length ?? 0
    if (afterLen > beforeLen) {
      targetBar = b
      targetIndex = afterLen - 1
      break
    }
  }

  showStaff()
  const sel =
    trackId === 'melody'
      ? { kind: 'note' as const, bar: targetBar, index: targetIndex }
      : { kind: 'note' as const, bar: targetBar, index: targetIndex, trackId }
  commit(res.score, { select: sel, activeMelodyId: trackId })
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
