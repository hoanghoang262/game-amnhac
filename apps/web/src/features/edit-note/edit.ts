import {
  type AccidentalKind,
  MAX_WRITTEN_PITCH,
  type MelodyInstrument,
  MIN_WRITTEN_PITCH,
  type Score,
  type ScoreNote,
} from '@vonhac/contracts'
import {
  clearRhythmHit,
  isTieContinuation,
  melodyTrackBars,
  moveNotePitchOnTrack,
  naturalMidi,
  nextNoteRefOnTrack,
  noteSoundingMidi,
  octaveOf,
  PRESETS,
  removeNoteOnTrack,
  setNoteAccidentalOnTrack,
  setNoteDurationOnTrack,
  startTicks,
  stepNotePitchOnTrack,
  toggleTieOnTrack,
} from '@vonhac/core'
import { apply, getEditor, select } from '@/entities/score'
import { audio } from '@/shared/audio'

/** Editing the selected note (or rhythm hit): the in-context handle and the teacher's keys. */

function trackInstrument(s: Score, trackId: string): MelodyInstrument {
  if (trackId === 'melody') return s.melody.instrument
  return s.extraMelodies.find((m) => m.id === trackId)?.instrument ?? s.melody.instrument
}

function hear(p: number | null, d = 4, trackId = 'melody', acc?: AccidentalKind): void {
  if (p === null) return
  const s = getEditor().score
  const midi = noteSoundingMidi({ p, ...(acc ? { acc } : {}) }, s.key, s.transpose)
  if (midi === null) return
  void audio.unlock()
  const dur = Math.max(0.3, Math.min(1, (d * 60) / s.bpm / 4))
  audio.noteWith(trackInstrument(s, trackId), midi, audio.now() + 0.005, dur)
}

export function selectedNote():
  | (ScoreNote & { bar: number; index: number; trackId: string })
  | null {
  const { score, selection } = getEditor()
  if (selection?.kind !== 'note') return null
  const trackId = selection.trackId ?? 'melody'
  const n = melodyTrackBars(score, trackId)?.[selection.bar]?.[selection.index]
  return n ? { ...n, bar: selection.bar, index: selection.index, trackId } : null
}

export function hearSelected(): void {
  const n = selectedNote()
  if (n) hear(n.p, n.d, n.trackId, n.acc)
}

/** Select the next (1) or previous (-1) note of the active melody track, or hit of the same row. */
export function moveSelection(dir: 1 | -1): void {
  const { score, selection, activeMelodyId } = getEditor()
  if (!selection) {
    const tid = activeMelodyId
    const bars = melodyTrackBars(score, tid) ?? score.melody.bars
    for (let b = 0; b < bars.length; b++) {
      if ((bars[b] ?? []).length > 0) {
        select(
          tid === 'melody'
            ? { kind: 'note', bar: b, index: 0 }
            : { kind: 'note', bar: b, index: 0, trackId: tid },
        )
        return
      }
    }
    return
  }
  const tid = selection.kind === 'note' ? (selection.trackId ?? 'melody') : ''
  const bars =
    selection.kind === 'note'
      ? (melodyTrackBars(score, tid) ?? score.melody.bars)
      : (score.rhythm.find((r) => r.id === selection.row)?.bars ?? [])
  let b = selection.bar
  let i = selection.index + dir
  while (b >= 0 && b < bars.length) {
    const len = (bars[b] ?? []).length
    if (i >= 0 && i < len) {
      select(
        selection.kind === 'note'
          ? tid === 'melody'
            ? { kind: 'note', bar: b, index: i }
            : { kind: 'note', bar: b, index: i, trackId: tid }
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
  if (
    apply(stepNotePitchOnTrack(getEditor().score, n.trackId, n.bar, n.index, steps), { bar: n.bar })
  ) {
    hearSelected()
  }
}

/** Set the selected note (or rest) to a written pitch (`48..84`, C3..C6). */
export function setPitch(p: number): void {
  const n = selectedNote()
  if (!n || p === n.p) return
  const clamped = Math.max(MIN_WRITTEN_PITCH, Math.min(MAX_WRITTEN_PITCH, p))
  if (
    apply(moveNotePitchOnTrack(getEditor().score, n.trackId, n.bar, n.index, clamped), {
      bar: n.bar,
    })
  ) {
    hearSelected()
  }
}

/** Toggle an explicit accidental (`'sharp' | 'flat' | 'natural'`) on the selected pitched note. */
export function toggleNoteAccidental(acc: AccidentalKind): boolean {
  const n = selectedNote()
  if (!n || n.p === null) return false
  const nextAcc = n.acc === acc ? undefined : acc
  const ok = apply(
    setNoteAccidentalOnTrack(getEditor().score, n.trackId, n.bar, n.index, nextAcc),
    { bar: n.bar },
  )
  if (ok) hearSelected()
  return ok
}

/** Solfège digit 1..7 (Đô..Si) on the selected note, in the octave of its pitch (else octave 4). */
export function setSolfege(i: number): boolean {
  const n = selectedNote()
  if (!n) return false
  const oct = n.p === null ? 4 : octaveOf(n.p)
  let p = naturalMidi(i, oct)
  if (p > MAX_WRITTEN_PITCH) p -= 12
  if (p < MIN_WRITTEN_PITCH) p += 12
  setPitch(p)
  return true
}

/** Change the value (sixteenths) of the selected note. */
export function setValue(d: number): void {
  const n = selectedNote()
  if (!n) return
  apply(setNoteDurationOnTrack(getEditor().score, n.trackId, n.bar, n.index, d), { bar: n.bar })
}

export function canTie(): boolean {
  const n = selectedNote()
  const s = getEditor().score
  if (!n || n.p === null || !PRESETS[s.preset].ties) return false
  if (n.tie) return true
  const nx = nextNoteRefOnTrack(s, n.trackId, n.bar, n.index)
  const bars = melodyTrackBars(s, n.trackId)
  const target = nx ? bars?.[nx.bar]?.[nx.index] : undefined
  if (!target) return false
  const curSound = noteSoundingMidi(n, s.key, 0)
  return curSound !== null && noteSoundingMidi(target, s.key, 0) === curSound
}

export function toggleTieSelected(): void {
  const n = selectedNote()
  if (n) apply(toggleTieOnTrack(getEditor().score, n.trackId, n.bar, n.index), { bar: n.bar })
}

/** Delete the selected note or hit; the selection moves to its neighbour. */
export function deleteSelected(): void {
  const { score, selection } = getEditor()
  if (!selection) return
  if (selection.kind === 'note') {
    const { bar, index } = selection
    const tid = selection.trackId ?? 'melody'
    const len = (melodyTrackBars(score, tid)?.[bar] ?? []).length
    const next = index < len - 1 ? index : index - 1
    apply(removeNoteOnTrack(score, tid, bar, index), {
      bar,
      select:
        next >= 0
          ? tid === 'melody'
            ? { kind: 'note', bar, index: next }
            : { kind: 'note', bar, index: next, trackId: tid }
          : null,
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
