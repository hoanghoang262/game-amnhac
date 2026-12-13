import type { Score } from '@vonhac/contracts'
import { barCapacity, type PlayEvent, rangePlayTimeline, type ScoreTimeline } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { getEditor, subscribeEditor } from '@/entities/score'
import { audio, band } from '@/shared/audio'
import { getPrefs } from '@/shared/settings/prefs'

/**
 * Playback of the open score through the band (melody + rhythm rows + optional metronome).
 * React sees only `playing` / `loop` / `range` (rare changes). Per-note things (lit keys, glowing
 * notes, bouncing pictures, the current bar) go through `subscribePlayhead`, called from the
 * band's latency-compensated callbacks, so widgets write DOM attributes, never React state.
 */

export type PlayheadEvent =
  | { kind: 'on'; e: PlayEvent }
  | { kind: 'off'; e: PlayEvent }
  | { kind: 'bar'; bar: number }
  | { kind: 'start' }
  | { kind: 'stop' }

export interface PlaybackState {
  playing: boolean
  loop: boolean
  /** Bars to play (inclusive), chosen on the overview strip; null = the whole song. */
  range: { from: number; to: number } | null
}

const METRO = 'metro'
const METRO_VOLUME = 0.45

let state: PlaybackState = { playing: false, loop: false, range: null }
const listeners = new Set<() => void>()
const heads = new Set<(e: PlayheadEvent) => void>()
let timeline: ScoreTimeline | null = null
let playedScore: Score | null = null

function set(patch: Partial<PlaybackState>) {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

const emit = (e: PlayheadEvent) => {
  for (const h of heads) h(e)
}

export const getPlayback = (): PlaybackState => state

export function usePlayback<T>(select: (s: PlaybackState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => select(state),
  )
}

/** Per-note events while playing (attach DOM effects here). */
export function subscribePlayhead(fn: (e: PlayheadEvent) => void): () => void {
  heads.add(fn)
  return () => heads.delete(fn)
}

/** The score bar under an absolute tick of the current timeline (clipped events keep old bars). */
function barAt(tl: ScoreTimeline, tick: number): number | null {
  for (const b of tl.bars) if (tick >= b.tick && tick < b.tick + b.ticks) return b.bar
  return null
}

function metronomeEvents(tl: ScoreTimeline): PlayEvent[] {
  return tl.beats
    .filter((b) => b.tick >= tl.countInTicks)
    .map((b, i) => ({
      time: b.time,
      duration: 0,
      tick: b.tick,
      ticks: 1,
      track: METRO,
      midi: null,
      perc: 'thanh-phach' as const,
      bar: -1,
      index: i,
    }))
}

/** Track settings for the band from the score and the session mutes (explicit on every play). */
function trackSettings(s: Score) {
  const muted = getEditor().muted
  const tracks: Record<
    string,
    { volume: number; muted: boolean; instrument?: typeof s.melody.instrument }
  > = {
    melody: { instrument: s.melody.instrument, volume: s.volumes.melody, muted: !!muted.melody },
    [METRO]: { volume: METRO_VOLUME, muted: false },
  }
  for (const m of s.extraMelodies) {
    tracks[m.id] = {
      instrument: m.instrument,
      volume: s.volumes.rows[m.id] ?? 0.8,
      muted: !!muted[m.id],
    }
  }
  for (const r of s.rhythm) {
    tracks[r.id] = { volume: s.volumes.rows[r.id] ?? 0.8, muted: !!muted[r.id] }
  }
  return tracks
}

/** Make the band's track buses now (idle time), so pressing Play only schedules notes. */
export function preparePlayback(): void {
  if (state.playing) return
  const s = getEditor().score
  band.prepare(['melody', METRO, ...s.extraMelodies.map((m) => m.id), ...s.rhythm.map((r) => r.id)])
}

export function play(): void {
  const s = getEditor().score
  const prefs = getPrefs()
  const range = state.range
  const tl = range
    ? rangePlayTimeline(s, s.bpm, { from: range.from, to: range.to, countIn: prefs.countIn })
    : rangePlayTimeline(s, s.bpm, { countIn: prefs.countIn })
  if (tl.events.length === 0) return
  timeline = tl
  playedScore = s
  const events = prefs.metronome ? [...tl.events, ...metronomeEvents(tl)] : tl.events
  set({ playing: true })
  emit({ kind: 'start' })
  // Sound is unlocked inside the gesture; the band starts in the next task, so the click stays a
  // short task on a weak PC (the first note sounds START_DELAY after the band starts).
  void audio.unlock()
  clearTimeout(pending)
  pending = setTimeout(() => {
    pending = undefined
    if (state.playing && timeline === tl) startBand(s, tl, events)
  }, 0)
}

let pending: ReturnType<typeof setTimeout> | undefined

function startBand(s: Score, tl: ScoreTimeline, events: PlayEvent[]): void {
  const strong = new Set(tl.beats.filter((b) => b.strong).map((b) => b.tick))
  const beatsPerBar = barCapacity(s.timeSig) / 4
  let lastBar = -1
  band.play({
    events,
    bpm: s.bpm,
    totalTicks: tl.totalTicks,
    startTick: tl.countInTicks,
    loop: state.loop ? { from: tl.countInTicks, to: tl.totalTicks } : null,
    countInBeats: tl.countInTicks > 0 ? beatsPerBar : 0,
    isAccent: (e) => strong.has(e.tick),
    tracks: trackSettings(s),
    onEvent: (e) => {
      if (e.track === METRO) return
      const bar = barAt(tl, e.tick)
      if (bar !== null && bar !== lastBar) {
        lastBar = bar
        emit({ kind: 'bar', bar })
      }
      emit({ kind: 'on', e: e as PlayEvent })
    },
    onEventEnd: (e) => {
      if (e.track !== METRO) emit({ kind: 'off', e: e as PlayEvent })
    },
    onEnd: () => {
      timeline = null
      playedScore = null
      set({ playing: false })
      emit({ kind: 'stop' })
      queueMicrotask(preparePlayback)
    },
  })
  // A score without any sound (all rests) ends at once inside band.play.
  if (!band.playing && state.playing) set({ playing: false })
}

export function stop(): void {
  if (pending !== undefined) {
    // stopped before the band started: nothing sounds yet
    clearTimeout(pending)
    pending = undefined
    timeline = null
    playedScore = null
    if (state.playing) set({ playing: false })
    emit({ kind: 'stop' })
    return
  }
  band.stop()
  if (state.playing) set({ playing: false })
}

export function togglePlay(): void {
  if (state.playing) stop()
  else play()
}

export function setLoop(on: boolean): void {
  set({ loop: on })
  if (state.playing && timeline) {
    band.setLoop(on ? { from: timeline.countInTicks, to: timeline.totalTicks } : null)
  }
}

export function setRange(range: { from: number; to: number } | null): void {
  const was = state.playing
  if (was) stop()
  set({ range })
}

/** Live tempo (also saved in the score by the caller). */
export function setLiveBpm(bpm: number): void {
  band.setBpm(bpm)
}

/** Live track change (volume / mute / instrument) while playing. */
export function setLiveTrack(
  track: string,
  patch: { volume?: number; muted?: boolean; instrument?: Score['melody']['instrument'] },
): void {
  band.setTrack(track, patch)
}

/**
 * Stop when what is playing no longer matches the score (notes, rows, key, transpose, time
 * signature changed). Tempo, volumes, instrument and the title change live without stopping.
 */
export function initPlaybackSync(): () => void {
  preparePlayback()
  return subscribeEditor(() => {
    if (!state.playing) preparePlayback()
    if (!state.playing || !playedScore) return
    const s = getEditor().score
    const p = playedScore
    const extraChanged =
      s.extraMelodies.length !== p.extraMelodies.length ||
      s.extraMelodies.some(
        (m, i) => m.id !== p.extraMelodies[i]?.id || m.bars !== p.extraMelodies[i]?.bars,
      )
    if (
      s.melody.bars !== p.melody.bars ||
      extraChanged ||
      s.rhythm !== p.rhythm ||
      s.key !== p.key ||
      s.transpose !== p.transpose ||
      s.timeSig !== p.timeSig ||
      s.pickupTicks !== p.pickupTicks
    ) {
      stop()
    }
  })
}
