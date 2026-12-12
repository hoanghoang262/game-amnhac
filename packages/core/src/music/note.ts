import type { Ticks } from './timesig'

/** A note or a rest. `midi === null` means a rest. */
export interface Note {
  id: string
  midi: number | null
  ticks: Ticks
}

let counter = 0

/** Unique id for a note. Session-unique (a counter, so core stays deterministic); not stable across reloads (ids are regenerated on import). */
export function newNoteId(): string {
  counter += 1
  return `n${counter.toString(36)}`
}

export function makeNote(midi: number | null, ticks: Ticks, id: string = newNoteId()): Note {
  return { id, midi, ticks }
}

export function isRest(note: Note): boolean {
  return note.midi === null
}
