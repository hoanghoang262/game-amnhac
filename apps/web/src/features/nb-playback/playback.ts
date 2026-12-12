import { missingForPlay, rangeTimeline } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { actions, reportRefusal, subscribeStore } from '@/entities/page'
import { transport } from '@/shared/audio'
import { celebrate } from '@/shared/lib/fx'
import { showToast } from '@/shared/lib/toast'
import { getPrefs } from '@/shared/settings/prefs'

export interface PlaybackState {
  playing: boolean
  /** Note/rest/bead being played right now (drives the highlight and playhead). */
  currentId: string | null
  /** Piano keys to light. */
  lit: ReadonlySet<number>
  /** The one-measure count-in is sounding (before the first note). */
  countingIn: boolean
}

const IDLE: PlaybackState = { playing: false, currentId: null, lit: new Set(), countingIn: false }
let state: PlaybackState = IDLE
const listeners = new Set<() => void>()

const litListeners = new Set<(lit: ReadonlySet<number>) => void>()
/** Non-React subscription for the piano: lit keys are painted straight onto the DOM, never via re-render. */
export function subscribeLit(fn: (lit: ReadonlySet<number>) => void): () => void {
  litListeners.add(fn)
  return () => litListeners.delete(fn)
}

function set(next: PlaybackState) {
  const litChanged = next.lit !== state.lit
  state = next
  for (const l of listeners) l()
  if (litChanged) for (const l of litListeners) l(next.lit)
}

export function usePlayback(): PlaybackState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export function startPlayback(): void {
  const s = actions.getState()
  const missing = missingForPlay(s.piece, s.level)
  if (missing) {
    reportRefusal(missing === 'row' ? 'no-row' : missing === 'clef' ? 'no-clef' : 'no-sig')
    return
  }
  const pf = getPrefs()
  const timeline = rangeTimeline(s.piece, s.bpm, {
    from: pf.fromMeasure ?? undefined,
    to: pf.toMeasure ?? undefined,
    countIn: pf.countIn && !s.loop,
  })
  if (timeline.events.length === 0) {
    showToast('🎵 Chưa có nốt')
    return
  }
  actions.select(null)
  manualStop = false
  set({
    playing: true,
    currentId: null,
    lit: new Set(),
    countingIn: (timeline.countInTicks ?? 0) > 0,
  })
  transport.play({
    timeline,
    bpm: s.bpm,
    loop: s.loop,
    metronome: s.metronome,
    onNoteOn: (ev) =>
      set({
        playing: true,
        countingIn: false,
        currentId: ev.noteId,
        lit: ev.midi === null ? new Set() : new Set([ev.midi]),
      }),
    onNoteOff: () => set({ ...state, lit: new Set() }),
    onEnd: () => {
      set(IDLE)
      if (!manualStop) celebrate()
    },
  })
}

let manualStop = false

export function stopPlayback(): void {
  if (!state.playing) return
  manualStop = true
  transport.stop()
  set(IDLE)
}

export function togglePlayback(): void {
  if (state.playing) stopPlayback()
  else startPlayback()
}

/** Keep the transport in step with the store: editing the page stops playback; tempo/loop/metronome apply live. */
export function initPlaybackSync(): () => void {
  let prev = actions.getState()
  return subscribeStore(() => {
    const cur = actions.getState()
    if (state.playing) {
      if (cur.piece !== prev.piece || cur.level !== prev.level) stopPlayback()
      else {
        if (cur.bpm !== prev.bpm) transport.setBpm(cur.bpm)
        if (cur.loop !== prev.loop) transport.setLoop(cur.loop)
        if (cur.metronome !== prev.metronome) transport.setMetronome(cur.metronome)
      }
    }
    prev = cur
  })
}
