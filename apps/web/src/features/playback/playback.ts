import type { Score } from '@vonhac/contracts'
import {
  barCapacity,
  barCount,
  hasPickup,
  type PlayEvent,
  rangePlayTimeline,
  type ScoreTimeline,
} from '@vonhac/core'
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
  /** Pause automatically after each 4-bar phrase ("Dừng từng câu"). */
  pauseByPhrase: boolean
  /** Next phrase index (0-based) to play in `pauseByPhrase` mode. */
  phraseIndex: number
  /** Non-null right after auto-pausing at the end of phrase N so UI can show "Tiếp Câu N+2". */
  pausedAfterPhrase: number | null
}

export const BARS_PER_PHRASE = 4

const METRO = 'metro'
const METRO_VOLUME = 0.45

let state: PlaybackState = {
  playing: false,
  loop: false,
  range: null,
  pauseByPhrase: false,
  phraseIndex: 0,
  pausedAfterPhrase: null,
}
const listeners = new Set<() => void>()
const heads = new Set<(e: PlayheadEvent) => void>()
let timeline: ScoreTimeline | null = null
let playedScore: Score | null = null
let oneShotPlayback = false
let manualStop = false
let activePhraseRun: { finishedIndex: number; nextIndex: number | null } | null = null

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

/** Compute 4-bar phrase ranges (inclusive bar indices), grouping an optional pickup with phrase 0. */
export function phraseRanges(s: Score): { from: number; to: number }[] {
  const total = barCount(s)
  if (total <= 0) return []
  const ranges: { from: number; to: number }[] = []
  if (hasPickup(s)) {
    const firstEnd = Math.min(BARS_PER_PHRASE, total - 1)
    ranges.push({ from: 0, to: firstEnd })
    for (let from = firstEnd + 1; from < total; from += BARS_PER_PHRASE) {
      ranges.push({ from, to: Math.min(from + BARS_PER_PHRASE - 1, total - 1) })
    }
    return ranges
  }
  for (let from = 0; from < total; from += BARS_PER_PHRASE) {
    ranges.push({ from, to: Math.min(from + BARS_PER_PHRASE - 1, total - 1) })
  }
  return ranges
}

function launchTimeline(
  s: Score,
  tl: ScoreTimeline,
  opts: {
    allowLoop: boolean
    phraseRun: { finishedIndex: number; nextIndex: number | null } | null
    patch?: Partial<PlaybackState>
  },
): void {
  const prefs = getPrefs()
  timeline = tl
  playedScore = s
  oneShotPlayback = !opts.allowLoop
  activePhraseRun = opts.phraseRun
  const events = prefs.metronome ? [...tl.events, ...metronomeEvents(tl)] : tl.events
  set({ playing: true, ...opts.patch })
  emit({ kind: 'start' })
  // Sound is unlocked inside the gesture; the band starts in the next task, so the click stays a
  // short task on a weak PC (the first note sounds START_DELAY after the band starts).
  void audio.unlock()
  clearTimeout(pending)
  pending = setTimeout(() => {
    pending = undefined
    if (state.playing && timeline === tl) startBand(s, tl, events, opts.allowLoop)
  }, 0)
}

export function play(): void {
  const s = getEditor().score
  const prefs = getPrefs()
  if (state.pauseByPhrase) {
    const phrases = phraseRanges(s)
    if (phrases.length === 0) return
    const startIdx =
      state.phraseIndex >= 0 && state.phraseIndex < phrases.length ? state.phraseIndex : 0
    // Pick the current phrase (or wrap to the first playable phrase if trailing bars are empty).
    let chosenIdx = -1
    let chosenTl: ScoreTimeline | null = null
    for (let offset = 0; offset < phrases.length; offset++) {
      const idx = (startIdx + offset) % phrases.length
      const pr = phrases[idx] as { from: number; to: number }
      const tl = rangePlayTimeline(s, s.bpm, {
        from: pr.from,
        to: pr.to,
        countIn: prefs.countIn,
      })
      if (tl.events.length > 0) {
        chosenIdx = idx
        chosenTl = tl
        break
      }
    }
    if (chosenIdx < 0 || !chosenTl) return
    // Determine whether another playable phrase follows so onEnd knows whether to pause or wrap.
    let nextIndex: number | null = null
    for (let idx = chosenIdx + 1; idx < phrases.length; idx++) {
      const pr = phrases[idx] as { from: number; to: number }
      if (rangePlayTimeline(s, s.bpm, { from: pr.from, to: pr.to }).events.length > 0) {
        nextIndex = idx
        break
      }
    }
    launchTimeline(s, chosenTl, {
      allowLoop: false,
      phraseRun: { finishedIndex: chosenIdx, nextIndex },
      patch: { phraseIndex: chosenIdx, pausedAfterPhrase: null },
    })
    return
  }
  const range = state.range
  const tl = range
    ? rangePlayTimeline(s, s.bpm, { from: range.from, to: range.to, countIn: prefs.countIn })
    : rangePlayTimeline(s, s.bpm, { countIn: prefs.countIn })
  if (tl.events.length === 0) return
  launchTimeline(s, tl, {
    allowLoop: true,
    phraseRun: null,
    patch: state.pausedAfterPhrase !== null ? { pausedAfterPhrase: null } : undefined,
  })
}

/** Play ONLY `[fromBar..toBar]` once without altering user's global loop or range settings. */
export function playPhrase(fromBar: number, toBar: number): void {
  if (state.playing) stop()
  const s = getEditor().score
  const total = barCount(s)
  if (total <= 0) return
  const from = Math.max(0, Math.min(Math.floor(fromBar), total - 1))
  const to = Math.max(from, Math.min(Math.floor(toBar), total - 1))
  const prefs = getPrefs()
  const tl = rangePlayTimeline(s, s.bpm, { from, to, countIn: prefs.countIn })
  if (tl.events.length === 0) return
  launchTimeline(s, tl, { allowLoop: false, phraseRun: null })
}

let pending: ReturnType<typeof setTimeout> | undefined

function startBand(s: Score, tl: ScoreTimeline, events: PlayEvent[], allowLoop: boolean): void {
  const strong = new Set(tl.beats.filter((b) => b.strong).map((b) => b.tick))
  const beatsPerBar = barCapacity(s.timeSig) / 4
  let lastBar = -1
  band.play({
    events,
    bpm: s.bpm,
    totalTicks: tl.totalTicks,
    startTick: tl.countInTicks,
    loop: allowLoop && state.loop ? { from: tl.countInTicks, to: tl.totalTicks } : null,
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
      const phraseRun = activePhraseRun
      const wasManual = manualStop
      timeline = null
      playedScore = null
      oneShotPlayback = false
      activePhraseRun = null
      if (!wasManual && phraseRun && state.pauseByPhrase) {
        if (phraseRun.nextIndex !== null) {
          set({
            playing: false,
            phraseIndex: phraseRun.nextIndex,
            pausedAfterPhrase: phraseRun.finishedIndex,
          })
        } else {
          set({ playing: false, phraseIndex: 0, pausedAfterPhrase: null })
        }
      } else {
        set({ playing: false })
      }
      emit({ kind: 'stop' })
      queueMicrotask(preparePlayback)
    },
  })
  // A score without any sound (all rests) ends at once inside band.play.
  if (!band.playing && state.playing) set({ playing: false })
}

export function stop(): void {
  activePhraseRun = null
  oneShotPlayback = false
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
  manualStop = true
  try {
    band.stop()
  } finally {
    manualStop = false
  }
  if (state.playing) set({ playing: false })
}

export function togglePlay(): void {
  if (state.playing) stop()
  else play()
}

export function setLoop(on: boolean): void {
  set({ loop: on })
  if (state.playing && timeline && !oneShotPlayback) {
    band.setLoop(on ? { from: timeline.countInTicks, to: timeline.totalTicks } : null)
  }
}

export function setRange(range: { from: number; to: number } | null): void {
  const was = state.playing
  if (was) stop()
  set({ range })
}

/** Toggle phrase-by-phrase playback ("Dừng từng câu") and reset the phrase cursor. */
export function setPauseByPhrase(on: boolean): void {
  if (state.playing) stop()
  set({ pauseByPhrase: on, phraseIndex: 0, pausedAfterPhrase: null })
}

/** Reset the phrase cursor back to phrase 0 ("Câu 1"). */
export function resetPhraseCursor(): void {
  if (state.phraseIndex === 0 && state.pausedAfterPhrase === null) return
  set({ phraseIndex: 0, pausedAfterPhrase: null })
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
  let lastId = getEditor().id
  let lastBars = barCount(getEditor().score)
  let lastPickup = getEditor().score.pickupTicks
  return subscribeEditor(() => {
    const ed = getEditor()
    const s = ed.score
    const curBars = barCount(s)
    if (ed.id !== lastId || curBars !== lastBars || s.pickupTicks !== lastPickup) {
      lastId = ed.id
      lastBars = curBars
      lastPickup = s.pickupTicks
      resetPhraseCursor()
    }
    if (!state.playing) preparePlayback()
    if (!state.playing || !playedScore) return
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
