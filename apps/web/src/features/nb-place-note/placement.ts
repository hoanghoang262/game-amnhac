import { LEVELS, makeNote, noteColor } from '@vonhac/core'
import { actions, reportRefusal } from '@/entities/page'
import { previewNote } from '@/shared/audio/preview'
import { burstAtElement, celebratePlacement } from '@/shared/lib/fx'

/** Where a staff drop landed (see notation/layout `locate`). */
export interface StaffSpot {
  measure: number
  index: number
  midi: number
}

function paletteItem(index: number) {
  const s = actions.getState()
  return LEVELS[s.level].palette[index]
}

/** Staff levels: put a palette note/rest at a spot. Plays the note on success, explains a refusal. */
export function placePaletteOnStaff(index: number, spot: StaffSpot): boolean {
  const item = paletteItem(index)
  if (!item || item.kind === 'bead') return false
  const midi = item.kind === 'rest' ? null : spot.midi
  const note = makeNote(midi, item.ticks)
  const r = actions.insertNote(spot.measure, spot.index, note)
  if (!r.ok) {
    reportRefusal(r.reason, spot.measure)
    return false
  }
  celebratePlacement(note.id, midi)
  previewNote(midi, item.ticks, actions.getState().bpm)
  return true
}

/** Staff levels: move a placed note (and change its pitch when dragged up or down). */
export function dropNoteOnStaff(
  id: string,
  spot: StaffSpot,
  isRest: boolean,
  oldMidi: number | null,
): boolean {
  const midi = isRest ? null : spot.midi
  const r = actions.relocateNote(id, spot.measure, spot.index, midi)
  if (!r.ok) {
    reportRefusal(r.reason, spot.measure)
    return false
  }
  if (midi !== null && midi !== oldMidi) previewNote(midi, 2, actions.getState().bpm)
  celebratePlacement(id, midi)
  return true
}

/** Lớp 1: put a bead from the palette into a slot (replaces what was there). */
export function placeBead(index: number, slot: number): boolean {
  const item = paletteItem(index)
  if (item?.kind !== 'bead') return false
  const r = actions.setBeadSlot(slot, item.midi)
  if (!r.ok) {
    reportRefusal(r.reason)
    return false
  }
  previewNote(item.midi, 2, actions.getState().bpm)
  burstAtElement(`.composition [data-slot="${slot}"]`, noteColor(item.midi) ?? '#e53935')
  return true
}

/** Lớp 1: move a bead to another slot. */
export function dropBead(fromSlot: number, toSlot: number): boolean {
  const r = actions.moveBead(fromSlot, toSlot)
  if (!r.ok) {
    reportRefusal(r.reason)
    return false
  }
  return true
}
