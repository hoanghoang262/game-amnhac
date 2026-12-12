import { tickSeconds } from '@vonhac/core'
import { audio } from './engine'

/** Short sound when a note is placed or its pitch changes (never longer than ~1 s). */
export function previewNote(midi: number | null, ticks = 2, bpm = 80): void {
  if (midi === null) return
  void audio.unlock()
  const dur = Math.max(0.3, Math.min(1, ticks * tickSeconds(bpm)))
  audio.note(midi, audio.now() + 0.005, dur)
}
