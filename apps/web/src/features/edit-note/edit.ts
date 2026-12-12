import { MAX_PITCH, MIN_PITCH, type ScoreNote } from '@vonhac/contracts'
import {
  clearRhythmHit,
  deleteScoreNote,
  isTieContinuation,
  movePitch,
  naturalMidi,
  nextNoteRef,
  octaveOf,
  PRESETS,
  setDuration,
  setScorePitch,
  soundingMidi,
  startTicks,
  toggleTie,
} from '@vonhac/core'
import { apply, getEditor, select } from '@/entities/score'
import { audio } from '@/shared/audio'

/** Editing the selected note (or rhythm hit): the in-context handle and the teacher's keys. */

function hear(p: number | null, d = 4): void {
  if (p === null) return
  const s = getEditor().score
  void audio.unlock()
  const dur = Math.max(0.3, Math.min(1, (d * 60) / s.bpm / 4))
  audio.noteWith(s.melody.instrument, soundingMidi(p, s.key, s.transpose), audio.now() + 0.005, dur)
}

export function selectedNote(): (ScoreNote & { bar: number; index: number }) | null {
  const { score, selection } = getEditor()
  if (selection?.kind !== 'note') return null
  const n = score.melody.bars[selection.bar]?.[selection.index]
  return n ? { ...n, bar: selection.bar, index: selection.index } : null
}

export function hearSelected(): void {
  const n = selectedNote()
  if (n) hear(n.p, n.d)
}

/** Select the next (1) or previous (-1) note of the melody, or hit of the same row. */
export function moveSelection(dir: 1 | -1): void {
  const { score, selection } = getEditor()
  if (!selection) {
    for (let b = 0; b < score.melody.bars.length; b++) {
      if ((score.melody.bars[b] ?? []).length > 0) {
        select({ kind: 'note', bar: b, index: 0 })
        return
      }
    }
    return
  }
  const bars =
    selection.kind === 'note'
      ? score.melody.bars
      : (score.rhythm.find((r) => r.id === selection.row)?.bars ?? [])
  let b = selection.bar
  let i = selection.index + dir
  while (b >= 0 && b < bars.length) {
    const len = (bars[b] ?? []).length
    if (i >= 0 && i < len) {
      select(
        selection.kind === 'note'
          ? { kind: 'note', bar: b, index: i }
          : { ...selection, bar: b, index: i },
      )
      if (selection.kind === 'note') hearSelected()
      return
    }
    b += dir
    i = dir === 1 ? 0 : (bars[b] ?? []).length - 1
  }
}

/** Raise (+) / lower (-) the selected note by diatonic steps. */
export function pitchBy(steps: number): void {
  const n = selectedNote()
  if (!n || n.p === null) return
  if (apply(movePitch(getEditor().score, n.bar, n.index, steps), { bar: n.bar })) {
    hearSelected()
  }
}

/** Set the selected note (or rest) to a written pitch. */
export function setPitch(p: number): void {
  const n = selectedNote()
  if (!n || p === n.p) return
  const clamped = Math.max(MIN_PITCH, Math.min(MAX_PITCH, p))
  if (apply(setScorePitch(getEditor().score, n.bar, n.index, clamped), { bar: n.bar })) {
    hearSelected()
  }
}

/** Solfège digit 1..7 (Đô..Si) on the selected note, in the octave of its pitch (else octave 4). */
export function setSolfege(i: number): boolean {
  const n = selectedNote()
  if (!n) return false
  const oct = n.p === null ? 4 : octaveOf(n.p)
  let p = naturalMidi(i, oct)
  if (p > MAX_PITCH) p -= 12
  if (p < MIN_PITCH) p += 12
  setPitch(p)
  return true
}

/** Change the value (sixteenths) of the selected note. */
export function setValue(d: number): void {
  const n = selectedNote()
  if (!n) return
  apply(setDuration(getEditor().score, n.bar, n.index, d), { bar: n.bar })
}

export function canTie(): boolean {
  const n = selectedNote()
  const s = getEditor().score
  if (!n || n.p === null || !PRESETS[s.preset].ties) return false
  if (n.tie) return true
  const nx = nextNoteRef(s, n.bar, n.index)
  return !!nx && s.melody.bars[nx.bar]?.[nx.index]?.p === n.p
}

export function toggleTieSelected(): void {
  const n = selectedNote()
  if (n) apply(toggleTie(getEditor().score, n.bar, n.index), { bar: n.bar })
}

/** Delete the selected note or hit; the selection moves to its neighbour. */
export function deleteSelected(): void {
  const { score, selection } = getEditor()
  if (!selection) return
  if (selection.kind === 'note') {
    const { bar, index } = selection
    const len = (score.melody.bars[bar] ?? []).length
    const next = index < len - 1 ? index : index - 1
    apply(deleteScoreNote(score, bar, index), {
      bar,
      select: next >= 0 ? { kind: 'note', bar, index: next } : null,
    })
    return
  }
  const row = score.rhythm.find((r) => r.id === selection.row)
  const hits = row?.bars[selection.bar] ?? []
  const tick = startTicks(hits)[selection.index]
  if (tick === undefined) return
  apply(clearRhythmHit(score, selection.row, selection.bar, tick), {
    bar: selection.bar,
    select: null,
  })
}

/** Is this note the second half of a tie (it takes no syllable)? */
export function isTiedOn(bar: number, index: number): boolean {
  return isTieContinuation(getEditor().score, bar, index)
}
